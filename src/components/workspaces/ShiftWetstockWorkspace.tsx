import React, { useState, useEffect } from 'react';
import {
  Gauge,
  Upload,
  Webhook,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  FileSpreadsheet,
  GitMerge,
  ShieldAlert,
  Volume2,
  Square,
  ClipboardCheck,
  ShieldCheck,
  Lock,
  Radio,
} from 'lucide-react';
import { Language } from '../../data/translations';
import { JurisdictionCode } from '../../data/eastAfricaConfig';
import {
  getNellyVoiceState,
  resolveMaleNeuralVoice,
  speakNellyNeural,
  stopNellyNarration,
  subscribeNellyVoiceState,
} from '../../lib/neuralVoiceEngine';
import { DualModeWetstockPanel } from '../DualModeWetstockPanel';
import { WetstockManagementModule } from '../WetstockManagementModule';
import { getActiveTenant } from '../../multiTenantConfig';
import {
  PosVendorId,
  POS_VENDOR_METADATA,
  POS_COLUMN_PRESETS,
  ShiftReconciliationPayload,
  autoDetectVendorAndParse,
  parseCsvShiftExport,
  parseXmlShiftExport,
  mergeShiftReconciliationStreams,
  mergeShiftPayloadsOrderIndependent,
  validateStationIdMatch,
  validateWaybillDeduplication,
  buildManualQuickEntryPayload,
  generateSamplePosExport,
  generateSampleAtgOnlyExport,
} from '../../lib/pos-ingestion-adapter';
import {
  reconcileShift,
  ShiftReconciliationReport,
  validateTankReadingsBounds,
} from '../../lib/wetstock-engine';
import { addNcrs } from '../../lib/ncrStore';
import {
  closeShiftHandover,
  resolveVarianceInvestigation,
  getHandoverRecords,
  getAuditEventTrail,
  getRecordedWaybills,
  recordWaybills,
  subscribeWetstockAuditLedger,
  ShiftHandoverAuditRecord,
  AuditEventLogEntry,
} from '../../lib/wetstockAuditLedger';
import { hashAuditSignature } from '../../popiActCompliance';
import { enforceAuthorizationGate } from '../../lib/gear-ato-charter';

export type ShiftWetstockSubTab = 'shiftCashUp' | 'posImport' | 'varianceEngine';

interface ShiftWetstockWorkspaceProps {
  lang: Language;
  jurisdiction?: JurisdictionCode;
  activeSubTab: ShiftWetstockSubTab;
  onSubTabChange: (sub: ShiftWetstockSubTab) => void;
  onNavigateTarget: (target: string) => void;
  onOpenStatutoryModal: () => void;
  onOpenCertModal: () => void;
}

export const ShiftWetstockWorkspace: React.FC<ShiftWetstockWorkspaceProps> = ({
  lang,
  jurisdiction = 'ZA',
  activeSubTab,
  onSubTabChange,
  onNavigateTarget,
  onOpenStatutoryModal,
  onOpenCertModal,
}) => {
  const tenant = getActiveTenant();
  const [voiceState, setVoiceState] = useState(getNellyVoiceState);
  const resolvedVoice = resolveMaleNeuralVoice(jurisdiction, lang);
  const isWetstockSpeaking =
    voiceState.isSpeaking && voiceState.activeSourceId === 'pillar2-wetstock-brief';

  useEffect(() => {
    return subscribeNellyVoiceState(setVoiceState);
  }, []);

  // POS Plug-In Adapter state
  const [selectedVendor, setSelectedVendor] = useState<PosVendorId>(
    (tenant.recommendedPosVendor as PosVendorId) || 'WINBRANCH'
  );
  const [dualAstronMode, setDualAstronMode] = useState<boolean>(
    Boolean(tenant.dualPosSetup)
  );
  const [primaryRaw, setPrimaryRaw] = useState<string>(() =>
    generateSamplePosExport(
      (tenant.recommendedPosVendor as PosVendorId) || 'WINBRANCH',
      tenant.recommendedPosVendor === 'ISIS' ? 'XML' : 'CSV',
      tenant.siteCode
    )
  );
  const [secondaryShopRaw, setSecondaryShopRaw] = useState<string>(() =>
    generateSamplePosExport('SYMPHONY', 'CSV', tenant.siteCode)
  );
  const [atgRaw, setAtgRaw] = useState<string>(() =>
    generateSampleAtgOnlyExport(tenant.siteCode, 'SHF-AST-01')
  );
  const [colOpeningOverride, setColOpeningOverride] = useState<string>(
    POS_COLUMN_PRESETS.WINBRANCH.openingStockCol
  );
  const [colClosingAtgOverride, setColClosingAtgOverride] = useState<string>(
    POS_COLUMN_PRESETS.WINBRANCH.closingAtgCol
  );

  // Manual Quick-Entry fallback state
  const [manualOpenLitres, setManualOpenLitres] = useState<number>(14000);
  const [manualDeliveryLitres, setManualDeliveryLitres] = useState<number>(8000);
  const [manualCloseLitres, setManualCloseLitres] = useState<number>(17980);
  const [manualOpenMeter, setManualOpenMeter] = useState<number>(100000);
  const [manualCloseMeter, setManualCloseMeter] = useState<number>(104000);
  const [manualCashTendered, setManualCashTendered] = useState<number>(90000);

  // Parsed payload & reconciliation report
  const [parsedPayload, setParsedPayload] = useState<ShiftReconciliationPayload | null>(null);
  const [reconReport, setReconReport] = useState<ShiftReconciliationReport | null>(null);
  const [webhookApiKey, setWebhookApiKey] = useState<string>('DEMO-POS-KEY-STN-ALPHA');
  const [webhookResult, setWebhookResult] = useState<string>('');
  const [adapterError, setAdapterError] = useState<string>('');
  const [atgStatusMsg, setAtgStatusMsg] = useState<string>('');

  // Step 3: Decoupled Shift Handover Closure & Supervisor Variance Investigation Sign-Off
  const [handoverRecords, setHandoverRecords] = useState<ShiftHandoverAuditRecord[]>(() =>
    getHandoverRecords()
  );
  const [auditEvents, setAuditEvents] = useState<AuditEventLogEntry[]>(() =>
    getAuditEventTrail()
  );
  const [handoverActor, setHandoverActor] = useState<string>('Forecourt Shift Cashier');
  const [assignedInvestigator, setAssignedInvestigator] = useState<string>(
    'Section 16.2 Site Supervisor'
  );
  const [handoverNote, setHandoverNote] = useState<string>('');
  const [supervisorName, setSupervisorName] = useState<string>('');
  const [supervisorRootCause, setSupervisorRootCause] = useState<string>('');
  const [supervisorCorrective, setSupervisorCorrective] = useState<string>('');
  const [step3Message, setStep3Message] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const unsub = subscribeWetstockAuditLedger((ledger) => {
      setHandoverRecords(ledger.handovers);
      setAuditEvents(ledger.events);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (tenant.recommendedPosVendor) {
      const v = tenant.recommendedPosVendor as PosVendorId;
      setSelectedVendor(v);
      setColOpeningOverride(POS_COLUMN_PRESETS[v].openingStockCol);
      setColClosingAtgOverride(POS_COLUMN_PRESETS[v].closingAtgCol);
    }
    setDualAstronMode(Boolean(tenant.dualPosSetup));
    setAtgRaw(generateSampleAtgOnlyExport(tenant.siteCode, 'SHF-AST-01'));
  }, [tenant.siteCode, tenant.recommendedPosVendor, tenant.dualPosSetup]);

  const handleLoadVendorSample = (vendor: PosVendorId) => {
    setSelectedVendor(vendor);
    setAdapterError('');
    setAtgStatusMsg('');
    setColOpeningOverride(POS_COLUMN_PRESETS[vendor].openingStockCol);
    setColClosingAtgOverride(POS_COLUMN_PRESETS[vendor].closingAtgCol);
    const fmt = POS_VENDOR_METADATA[vendor].defaultFormat === 'XML' ? 'XML' : 'CSV';
    setPrimaryRaw(generateSamplePosExport(vendor, fmt, tenant.siteCode));
    if (vendor === 'NAMOS') {
      setDualAstronMode(true);
      setSecondaryShopRaw(generateSamplePosExport('SYMPHONY', 'CSV', tenant.siteCode));
    }
  };

  const handleFileUpload = async (file: File | null, target: 'primary' | 'secondary' | 'atg') => {
    if (!file) return;
    const text = await file.text();
    if (target === 'primary') {
      setPrimaryRaw(text);
    } else if (target === 'secondary') {
      setSecondaryShopRaw(text);
    } else {
      setAtgRaw(text);
    }
  };

  const handleParseAndReconcile = () => {
    setAdapterError('');
    setAtgStatusMsg('');
    try {
      let canonical: ShiftReconciliationPayload;
      if (selectedVendor === 'MANUAL_QUICK_ENTRY') {
        canonical = buildManualQuickEntryPayload({
          siteCode: tenant.siteCode,
          shiftId: `SHF-MAN-${Date.now().toString(36).toUpperCase()}`,
          cashierOrSupervisor: 'Standalone Site Supervisor',
          tankReadings: [
            {
              tankId: 'TK-01',
              fuelGrade: 'ULP_95',
              tankCapacityLitres: 30000,
              openingLitres: manualOpenLitres,
              deliveryLitres: manualDeliveryLitres,
              closingAtgLitres: manualCloseLitres,
              waterLevelMm: 3,
              temperatureC: 15,
            },
          ],
          nozzleTotalizers: [
            {
              nozzleId: 'NZ-01',
              pumpNumber: 1,
              tankId: 'TK-01',
              fuelGrade: 'ULP_95',
              openingTotalizerLitres: manualOpenMeter,
              closingTotalizerLitres: manualCloseMeter,
              pumpTestReturnLitres: 0,
              unitPriceLocal: 22.5,
            },
          ],
          shopSales: {
            convenienceSalesLocal: 0,
            qsrFoodSalesLocal: 0,
            lubricantsAndGasLocal: 0,
            totalShopSalesLocal: 0,
          },
          tenders: {
            cashDropsLocal: manualCashTendered,
            cashOnHandLocal: 0,
            speedpointCardLocal: 0,
            fleetCardLocal: 0,
            eftLocal: 0,
            vouchersLocal: 0,
          },
        });
      } else {
        const trimmed = primaryRaw.trim();
        const primary =
          selectedVendor === 'GENERIC_CSV' || selectedVendor === 'GENERIC_XML'
            ? autoDetectVendorAndParse(trimmed, '', {
                siteCode: tenant.siteCode,
                columnOverrides: {
                  openingStockCol: colOpeningOverride,
                  closingAtgCol: colClosingAtgOverride,
                },
              })
            : trimmed.startsWith('<')
              ? parseXmlShiftExport(trimmed, selectedVendor, { siteCode: tenant.siteCode })
              : parseCsvShiftExport(trimmed, selectedVendor, {
                  siteCode: tenant.siteCode,
                  columnOverrides: {
                    openingStockCol: colOpeningOverride,
                    closingAtgCol: colClosingAtgOverride,
                  },
                });

        // 1. Station ID Hard Block
        const primarySiteCheck = validateStationIdMatch(
          primary.detectedSiteCode || primary.siteCode,
          tenant.siteCode
        );
        if (!primarySiteCheck.valid) {
          setAdapterError(primarySiteCheck.error!);
          return;
        }

        if (dualAstronMode && secondaryShopRaw.trim()) {
          const shopStream = parseCsvShiftExport(secondaryShopRaw, 'SYMPHONY', {
            siteCode: tenant.siteCode,
          });
          const secSiteCheck = validateStationIdMatch(
            shopStream.detectedSiteCode || shopStream.siteCode,
            tenant.siteCode
          );
          if (!secSiteCheck.valid) {
            setAdapterError(secSiteCheck.error!);
            return;
          }
          canonical = mergeShiftReconciliationStreams(primary, shopStream);
        } else {
          canonical = primary;
        }
      }

      // 2. Physical Tank Bounds Validation
      const boundsCheck = validateTankReadingsBounds(canonical.tankReadings);
      if (!boundsCheck.valid) {
        setAdapterError(boundsCheck.errors.join(' '));
        return;
      }

      // 3. Unique Waybill / Delivery Note Deduplication Hard Block
      const existingWaybills = getRecordedWaybills(tenant.siteCode).map((w) => w.waybillRef);
      const wbCheck = validateWaybillDeduplication(canonical, existingWaybills);
      if (!wbCheck.valid) {
        setAdapterError(wbCheck.errors.join(' '));
        return;
      }

      const report = reconcileShift(canonical);
      if (wbCheck.newWaybills.length > 0) {
        recordWaybills(tenant.siteCode, wbCheck.newWaybills, canonical.shiftId);
      }
      setParsedPayload(canonical);
      setReconReport(report);
      if (report.generatedNcrs.length > 0) {
        addNcrs(report.generatedNcrs);
      }
    } catch (err: any) {
      setAdapterError(err?.message || 'Failed to parse POS shift export.');
    }
  };

  /**
   * Order-independent ATG Telemetry import: enforces Station ID + tank bounds + waybills
   * and merges into `parsedPayload` WITHOUT overwriting existing POS sales / nozzle volumes.
   */
  const handleImportAtgPreservePos = () => {
    setAdapterError('');
    setAtgStatusMsg('');
    try {
      const trimmed = atgRaw.trim();
      const atgPayload = trimmed.startsWith('<')
        ? parseXmlShiftExport(trimmed, 'GENERIC_XML', { siteCode: tenant.siteCode })
        : autoDetectVendorAndParse(trimmed, 'atg_telemetry.csv', { siteCode: tenant.siteCode });

      const siteCheck = validateStationIdMatch(
        atgPayload.detectedSiteCode || atgPayload.siteCode,
        tenant.siteCode
      );
      if (!siteCheck.valid) {
        setAdapterError(siteCheck.error!);
        return;
      }

      const boundsCheck = validateTankReadingsBounds(atgPayload.tankReadings);
      if (!boundsCheck.valid) {
        setAdapterError(boundsCheck.errors.join(' '));
        return;
      }

      const existingWaybills = getRecordedWaybills(tenant.siteCode).map((w) => w.waybillRef);
      const wbCheck = validateWaybillDeduplication(atgPayload, existingWaybills);
      if (!wbCheck.valid) {
        setAdapterError(wbCheck.errors.join(' '));
        return;
      }

      const merged = mergeShiftPayloadsOrderIndependent(parsedPayload, atgPayload);
      const report = reconcileShift(merged);
      if (wbCheck.newWaybills.length > 0) {
        recordWaybills(tenant.siteCode, wbCheck.newWaybills, merged.shiftId);
      }
      setParsedPayload(merged);
      setReconReport(report);
      if (report.generatedNcrs.length > 0) {
        addNcrs(report.generatedNcrs);
      }

      const totalPosLitres = merged.fuelSalesByGrade.reduce((s, f) => s + f.posLitresSold, 0);
      setAtgStatusMsg(
        `ATG telemetry merged cleanly (${atgPayload.tankReadings.length} tank(s)) — existing POS sales volume (${totalPosLitres.toLocaleString()} L) preserved.`
      );
    } catch (err: any) {
      setAdapterError(err?.message || 'Failed to merge ATG telemetry.');
    }
  };

  const handleTestWebhook = async () => {
    setAdapterError('');
    setWebhookResult('Sending POST /api/v1/pos/shift-ingest...');
    try {
      const bodyPayload: Record<string, any> = {
        format: primaryRaw.trim().startsWith('<') ? 'XML' : 'CSV',
        vendor: selectedVendor,
        rawContent: primaryRaw,
        siteCode: tenant.siteCode,
        mergeWithExisting: true,
      };
      if (dualAstronMode && secondaryShopRaw.trim()) {
        bodyPayload.secondaryShopStream = {
          format: 'CSV',
          vendor: 'SYMPHONY',
          rawContent: secondaryShopRaw,
        };
      }

      const res = await fetch('/api/v1/pos/shift-ingest', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': webhookApiKey,
          'x-tenant-id': tenant.siteCode,
        },
        body: JSON.stringify(bodyPayload),
      });
      const data = await res.json();
      if (!res.ok) {
        setAdapterError(`HTTP ${res.status} (${data.code || 'REJECTED'}): ${data.error || 'Rejected'}`);
        setWebhookResult(`HTTP ${res.status}: ${data.error || 'Rejected'}`);
        return;
      }
      setParsedPayload(data.payload);
      setReconReport(data.reconciliation);
      if (data.reconciliation?.generatedNcrs?.length > 0) {
        addNcrs(data.reconciliation.generatedNcrs);
      }
      setWebhookResult(
        `HTTP 200 OK • ${data.auditEventType} • Ingestion ${data.ingestionId} • SHA-256: ${String(data.sha256Digest).slice(0, 16)}...`
      );
    } catch (err: any) {
      setWebhookResult(`Network error: ${err?.message || 'failed'}`);
    }
  };

  const handleCloseShiftHandover = async () => {
    setStep3Message(null);
    let gate;
    try {
      gate = await enforceAuthorizationGate('SHIFT_HANDOVER_SEAL', {
        actor: handoverActor || 'Forecourt Shift Cashier',
      });
    } catch (err: any) {
      setStep3Message({
        ok: false,
        text: err?.message || 'AUTHORIZATION_REQUIRED_OR_DRIFTED',
      });
      return;
    }

    const shiftId = reconReport?.shiftId || parsedPayload?.shiftId || 'SHF-CURRENT-01';
    const totalVarLitres = reconReport
      ? Math.round(reconReport.tankResults.reduce((s, tk) => s + tk.varianceLitres, 0) * 10) / 10
      : 0;
    const cashVar = reconReport?.cashUpSummary.cashVarianceLocal ?? 0;
    const hasOpenDiscrepancy = reconReport
      ? reconReport.overallStatus !== 'COMPLIANT' ||
        !reconReport.cashUpSummary.withinTolerance ||
        reconReport.generatedNcrs.length > 0
      : false;

    const ts = new Date().toISOString();
    let sig = `HANDOVER-${shiftId}-${Date.now()}`;
    try {
      sig = await hashAuditSignature(
        `${tenant.siteCode}|${shiftId}|${handoverActor}|${totalVarLitres}|${gate.active_auth_hash || ''}|${ts}`
      );
    } catch {
      // fallback
    }

    const res = closeShiftHandover({
      siteCode: tenant.siteCode,
      shiftId,
      handoverClosedBy: handoverActor || 'Forecourt Shift Cashier',
      assignedOwner: assignedInvestigator || 'Section 16.2 Site Supervisor',
      varianceLitres: totalVarLitres,
      varianceValueLocal: cashVar,
      currency: parsedPayload?.currency || 'ZAR',
      hasOpenDiscrepancy,
      linkedNcrIds: reconReport?.generatedNcrs.map((n) => n.id) || [],
      notes: handoverNote.trim() || undefined,
      sha256Signature: sig,
      parent_auth_hash: gate.active_auth_hash || undefined,
      parent_auth_id: gate.active_auth_id || undefined,
    });

    setStep3Message({
      ok: !hasOpenDiscrepancy,
      text:
        res.auditEvent.eventType === 'VARIANCE_OPEN_INVESTIGATION'
          ? `Shift handover closed & logged as VARIANCE_OPEN_INVESTIGATION (${res.record.varianceLitres} L variance, owner: ${res.record.assignedOwner}, ATO: ${gate.active_auth_hash?.slice(0, 10)}...). Variance remains OPEN until supervisor investigation sign-off.`
          : `Shift handover closed cleanly (${res.auditEvent.eventType}, SHA-256: ${sig.slice(0, 14)}..., ATO: ${gate.active_auth_hash?.slice(0, 10)}...).`,
    });
  };

  const handleResolveInvestigation = async (recordId: string) => {
    setStep3Message(null);
    try {
      const gate = await enforceAuthorizationGate('VARIANCE_INVESTIGATION_SIGNOFF', {
        actor: supervisorName || 'Section 16.2 Authorized Supervisor',
      });
      const ts = new Date().toISOString();
      let sig = `RES-${recordId}`;
      try {
        sig = await hashAuditSignature(
          `${recordId}|${supervisorName}|${supervisorRootCause}|${gate.active_auth_hash || ''}|${ts}`
        );
      } catch {
        // fallback
      }
      const res = resolveVarianceInvestigation(recordId, {
        supervisorName,
        supervisorRole: 'Section 16.2 Authorized Supervisor',
        rootCause: supervisorRootCause,
        correctiveAction: supervisorCorrective || 'Dip & meter calibration verified by supervisor.',
        sha256Signature: sig,
        parent_auth_hash: gate.active_auth_hash || undefined,
        parent_auth_id: gate.active_auth_id || undefined,
      });
      setSupervisorName('');
      setSupervisorRootCause('');
      setSupervisorCorrective('');
      setStep3Message({
        ok: true,
        text: `Supervisor investigation sign-off complete: ${res.auditEvent.eventType} logged by ${res.record.resolvedBySupervisor} (ATO: ${gate.active_auth_hash?.slice(0, 10)}...).`,
      });
    } catch (err: any) {
      setStep3Message({
        ok: false,
        text: err?.message || 'Supervisor name and root cause are required.',
      });
    }
  };

  const handleToggleWetstockVoice = () => {
    if (isWetstockSpeaking) {
      stopNellyNarration();
      return;
    }
    const varianceMsg = reconReport
      ? `Latest reconciliation status is ${reconReport.overallStatus} with ${reconReport.generatedNcrs.length} NCR alerts.`
      : 'Run Step 1 dips and meters, Step 2 deliveries and POS sales, and Step 3 shift handover sign-off.';
    void speakNellyNeural({
      text: `Shift Cash-Up and Wetstock briefing for ${tenant.stationName}. Connector mode is ${selectedVendor}. ${varianceMsg}`,
      countryCode: jurisdiction,
      lang,
      sourceId: 'pillar2-wetstock-brief',
    });
  };

  const openInvestigations = handoverRecords.filter(
    (h) => h.followUpStatus === 'OPEN_INVESTIGATION'
  );

  const step1Badge = 'Ready / Active';
  const step2Badge = adapterError
    ? 'Action Blocked'
    : reconReport
      ? 'Confirmed'
      : 'Awaiting Import';
  const step3Badge = adapterError
    ? 'Action Blocked'
    : openInvestigations.length > 0 || (reconReport && reconReport.overallStatus !== 'COMPLIANT')
      ? 'Open Investigation Required'
      : 'Within Tolerance';

  return (
    <div className="space-y-6" data-testid="pillar-workspace-shift-wetstock">
      {/* Guided 3-Step Frontline Shift Closure Flow */}
      <div
        data-testid="guided-shift-closure-flow"
        className="p-4 rounded-3xl bg-slate-900/95 border border-cyan-500/30 space-y-3 shadow-lg"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-white">
              Guided 3-Step Shift Handover &amp; Wetstock Closure
            </h3>
            <p className="text-xs text-slate-300">
              Follow Steps 1–3 in sequence. Discrepant shifts close handover as{' '}
              <span className="font-mono text-amber-300">VARIANCE_OPEN_INVESTIGATION</span> until supervisor sign-off.
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-black border ${
              step3Badge === 'Action Blocked'
                ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                : step3Badge === 'Open Investigation Required'
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
            }`}
          >
            {step3Badge}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
          {[
            {
              stepNum: 1,
              id: 'shiftCashUp' as const,
              testId: 'shift-step-1',
              title: '1. Verify Opening & Closing Dips/Meters',
              badge: step1Badge,
              badgeTone: 'bg-cyan-500/20 text-cyan-300',
            },
            {
              stepNum: 2,
              id: 'posImport' as const,
              testId: 'shift-step-2',
              title: '2. Confirm Deliveries & POS Sales',
              badge: step2Badge,
              badgeTone:
                step2Badge === 'Action Blocked'
                  ? 'bg-rose-500/20 text-rose-300'
                  : step2Badge === 'Confirmed'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-slate-800 text-slate-300',
            },
            {
              stepNum: 3,
              id: 'varianceEngine' as const,
              testId: 'shift-step-3',
              title: '3. Review Variance Status & Sign Off Handover',
              badge: step3Badge,
              badgeTone:
                step3Badge === 'Open Investigation Required'
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-emerald-500/20 text-emerald-300',
            },
          ].map((s) => {
            const active = activeSubTab === s.id;
            return (
              <button
                key={s.id}
                type="button"
                data-testid={s.testId}
                onClick={() => onSubTabChange(s.id)}
                className={`p-3 rounded-2xl border text-left transition flex flex-col justify-between gap-1.5 ${
                  active
                    ? 'bg-cyan-950/60 border-cyan-400 shadow'
                    : 'bg-slate-950/80 border-slate-800 hover:border-slate-600'
                }`}
              >
                <span className="font-black text-white">{s.title}</span>
                <span className={`self-start px-2 py-0.5 rounded-full text-[10px] font-black ${s.badgeTone}`}>
                  {s.badge}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Sub-navigation (Preserves existing workspace tabs) */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-2.5 rounded-2xl bg-slate-900 border border-slate-800">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'shiftCashUp' as const, label: '1. Shift Cash-Up & Dips/Meters', icon: Gauge },
            { id: 'posImport' as const, label: '2. POS / ATG & Deliveries Import', icon: Upload },
            { id: 'varianceEngine' as const, label: '3. Variance Review & Handover Sign-Off', icon: ShieldAlert },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`wetstock-subtab-${tab.id}`}
                onClick={() => onSubTabChange(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition ${
                  activeSubTab === tab.id
                    ? 'bg-cyan-500 text-slate-950 shadow'
                    : 'bg-slate-950 text-slate-300 hover:text-white border border-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="pillar2-voice-brief-btn"
            onClick={handleToggleWetstockVoice}
            className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition ${
              isWetstockSpeaking
                ? 'bg-rose-600 text-white'
                : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/40'
            }`}
          >
            {isWetstockSpeaking ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop Briefing</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5" />
                <span>Wetstock Brief ({resolvedVoice.voiceId})</span>
              </>
            )}
          </button>
          <span className="text-xs font-mono text-amber-300 px-2">
            Pillar 2 • Shift Cash-Up &amp; Wetstock ({tenant.siteCode})
          </span>
        </div>
      </div>

      {activeSubTab === 'shiftCashUp' && (
        <div className="space-y-6">
          <DualModeWetstockPanel />
        </div>
      )}

      {activeSubTab === 'posImport' && (
        <div className="space-y-6" data-testid="pos-ingestion-adapter-panel">
          {/* Connector Selector & Dual-Stream Astron Energy Note */}
          <div className="p-6 rounded-3xl bg-slate-900 border border-cyan-500/40 space-y-4 shadow-xl">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <h3 className="text-xl font-black text-white flex items-center gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-cyan-400" />
                  Universal POS, BOS &amp; ATG Ingestion Adapter (Active Site: {tenant.siteCode})
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Hard-enforces Station ID matching, unique waybill deduplication, physical tank bounds, and order-independent POS sales preservation across WinBranch, ISIS, NAMOS + Symphony, SmartFuel, Gilbarco, and Tokheim.
                </p>
              </div>
              <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs font-bold text-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  data-testid="pos-dual-stream-toggle"
                  checked={dualAstronMode}
                  onChange={(e) => setDualAstronMode(e.target.checked)}
                />
                <GitMerge className="w-4 h-4 text-amber-400" />
                <span>Dual-BOS Merge (Astron NAMOS + FreshStop Symphony)</span>
              </label>
            </div>

            {/* Vendor Buttons */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2">
              {(Object.keys(POS_VENDOR_METADATA) as PosVendorId[]).map((vId) => {
                const meta = POS_VENDOR_METADATA[vId];
                const isSelected = selectedVendor === vId;
                return (
                  <button
                    key={vId}
                    type="button"
                    data-testid={`pos-vendor-btn-${vId}`}
                    onClick={() => handleLoadVendorSample(vId)}
                    className={`p-3 rounded-2xl border text-left transition ${
                      isSelected
                        ? 'bg-cyan-500/20 border-cyan-400 text-white shadow'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-black">{meta.name.split(' ')[0]}</div>
                    <div className="text-[10px] text-amber-300 truncate">{meta.brandAlignment}</div>
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5">{meta.defaultFormat}</div>
                  </button>
                );
              })}
            </div>

            {selectedVendor === 'MANUAL_QUICK_ENTRY' ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 p-4 rounded-2xl bg-slate-950 border border-slate-800 text-xs">
                <div>
                  <label className="text-slate-300 font-bold block mb-1">Open Stock (L)</label>
                  <input type="number" value={manualOpenLitres} onChange={(e) => setManualOpenLitres(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono" />
                </div>
                <div>
                  <label className="text-slate-300 font-bold block mb-1">Delivery (L)</label>
                  <input type="number" value={manualDeliveryLitres} onChange={(e) => setManualDeliveryLitres(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono" />
                </div>
                <div>
                  <label className="text-slate-300 font-bold block mb-1">Close Dip (L)</label>
                  <input type="number" value={manualCloseLitres} onChange={(e) => setManualCloseLitres(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono" />
                </div>
                <div>
                  <label className="text-slate-300 font-bold block mb-1">Open Meter</label>
                  <input type="number" value={manualOpenMeter} onChange={(e) => setManualOpenMeter(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono" />
                </div>
                <div>
                  <label className="text-slate-300 font-bold block mb-1">Close Meter</label>
                  <input type="number" value={manualCloseMeter} onChange={(e) => setManualCloseMeter(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono" />
                </div>
                <div>
                  <label className="text-slate-300 font-bold block mb-1">Total Tendered</label>
                  <input type="number" value={manualCashTendered} onChange={(e) => setManualCashTendered(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-white font-mono" />
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Visual Column-Mapping Presets */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-2xl bg-slate-950 border border-slate-800 text-xs">
                  <div>
                    <label className="text-slate-400 font-bold block mb-1">
                      Visual Column Map: Opening Stock Header ({selectedVendor})
                    </label>
                    <input
                      type="text"
                      value={colOpeningOverride}
                      onChange={(e) => setColOpeningOverride(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-cyan-300 font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 font-bold block mb-1">
                      Visual Column Map: Closing ATG Header ({selectedVendor})
                    </label>
                    <input
                      type="text"
                      value={colClosingAtgOverride}
                      onChange={(e) => setColClosingAtgOverride(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-cyan-300 font-mono"
                    />
                  </div>
                </div>

                {/* Primary & Optional Dual-Stream Inputs */}
                <div className={`grid grid-cols-1 ${dualAstronMode ? 'lg:grid-cols-2' : ''} gap-4`}>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white">
                        Primary Stream ({POS_VENDOR_METADATA[selectedVendor].name})
                      </span>
                      <label className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 cursor-pointer font-bold">
                        Drop / Browse CSV or XML
                        <input
                          type="file"
                          accept=".csv,.xml,.txt"
                          className="hidden"
                          onChange={(e) => handleFileUpload(e.target.files?.[0] || null, 'primary')}
                        />
                      </label>
                    </div>
                    <textarea
                      rows={6}
                      data-testid="pos-primary-raw-textarea"
                      value={primaryRaw}
                      onChange={(e) => setPrimaryRaw(e.target.value)}
                      className="w-full p-3 rounded-xl bg-slate-950 border border-slate-800 font-mono text-[11px] text-slate-200"
                    />
                  </div>

                  {dualAstronMode && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-amber-300">
                          Secondary Stream (Symphony — FreshStop Shop &amp; QSR)
                        </span>
                        <label className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 cursor-pointer font-bold">
                          Browse Symphony CSV
                          <input
                            type="file"
                            accept=".csv,.txt"
                            className="hidden"
                            onChange={(e) => handleFileUpload(e.target.files?.[0] || null, 'secondary')}
                          />
                        </label>
                      </div>
                      <textarea
                        rows={6}
                        data-testid="pos-secondary-raw-textarea"
                        value={secondaryShopRaw}
                        onChange={(e) => setSecondaryShopRaw(e.target.value)}
                        className="w-full p-3 rounded-xl bg-slate-950 border border-amber-500/40 font-mono text-[11px] text-slate-200"
                      />
                    </div>
                  )}
                </div>

                {/* Subsequent ATG Telemetry Import Box (Preserves POS Sales Volumes) */}
                <div className="p-4 rounded-2xl bg-slate-950 border border-cyan-500/30 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <Radio className="w-4 h-4 text-cyan-400" />
                      <span className="font-black text-cyan-200">
                        ATG Probe Telemetry Stream (Order-Independent Merge — Preserves POS Sales Volumes)
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 cursor-pointer font-bold">
                        Upload ATG File
                        <input
                          type="file"
                          accept=".csv,.xml,.txt"
                          className="hidden"
                          onChange={(e) => handleFileUpload(e.target.files?.[0] || null, 'atg')}
                        />
                      </label>
                      <button
                        type="button"
                        data-testid="import-atg-merge-btn"
                        onClick={handleImportAtgPreservePos}
                        className="px-3.5 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black transition"
                      >
                        Import ATG &amp; Preserve POS Sales
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={3}
                    data-testid="atg-update-textarea"
                    value={atgRaw}
                    onChange={(e) => setAtgRaw(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-slate-900 border border-slate-800 font-mono text-[11px] text-cyan-100"
                  />
                  {atgStatusMsg && (
                    <div
                      data-testid="atg-merge-status"
                      className="text-xs font-bold text-emerald-300 flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span>{atgStatusMsg}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Actions: Parse Locally + Push via REST Webhook */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                data-testid="pos-parse-reconcile-btn"
                onClick={handleParseAndReconcile}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-2 transition"
              >
                <Sparkles className="w-4 h-4" />
                <span>Normalize &amp; Run Wetstock / Cash-Up Reconciliation</span>
              </button>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <input
                  type="text"
                  value={webhookApiKey}
                  onChange={(e) => setWebhookApiKey(e.target.value)}
                  aria-label="POS Webhook API Key"
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 font-mono text-slate-200 w-52"
                />
                <button
                  type="button"
                  data-testid="pos-test-webhook-btn"
                  onClick={handleTestWebhook}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-black flex items-center gap-1.5"
                >
                  <Webhook className="w-4 h-4" />
                  <span>POST /api/v1/pos/shift-ingest</span>
                </button>
              </div>
            </div>

            {adapterError && (
              <div
                role="alert"
                data-testid="pos-guardrail-error"
                className="p-3.5 rounded-xl bg-rose-950/70 border border-rose-500 text-xs text-rose-200 font-bold flex items-center gap-2"
              >
                <AlertTriangle className="w-4 h-4 text-rose-400 flex-shrink-0" />
                <span>{adapterError}</span>
              </div>
            )}
            {webhookResult && (
              <div
                data-testid="pos-webhook-status"
                className="p-3 rounded-xl bg-purple-950/40 border border-purple-500/40 text-xs font-mono text-purple-200"
              >
                {webhookResult}
              </div>
            )}
          </div>

          {/* Canonical Reconciliation Output */}
          {parsedPayload && reconReport && (
            <div
              data-testid="pos-reconciliation-output"
              className="p-6 rounded-3xl bg-slate-900 border border-emerald-500/40 space-y-4 shadow-xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <div className="text-xs font-mono text-cyan-300">
                    Sources: {reconReport.sourceVendors.join(' + ')} • Shift {reconReport.shiftId}
                  </div>
                  <h4 className="text-lg font-black text-white">
                    Normalized Shift Reconciliation &amp; Cash-Up Result
                  </h4>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-black ${
                    reconReport.overallStatus === 'COMPLIANT'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                  }`}
                >
                  {reconReport.overallStatus}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
                  <div className="text-slate-400">Fuel POS Revenue</div>
                  <div
                    data-testid="recon-fuel-pos-revenue"
                    className="text-lg font-mono font-black text-white"
                  >
                    {parsedPayload.currency} {reconReport.cashUpSummary.expectedFuelRevenueLocal.toLocaleString()}
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
                  <div className="text-slate-400">Shop / QSR Revenue</div>
                  <div className="text-lg font-mono font-black text-cyan-300">
                    {parsedPayload.currency} {reconReport.cashUpSummary.expectedShopRevenueLocal.toLocaleString()}
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
                  <div className="text-slate-400">Total Tendered</div>
                  <div className="text-lg font-mono font-black text-emerald-300">
                    {parsedPayload.currency} {reconReport.cashUpSummary.totalTenderedLocal.toLocaleString()}
                  </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
                  <div className="text-slate-400">Cash-Up Variance</div>
                  <div
                    className={`text-lg font-mono font-black ${
                      reconReport.cashUpSummary.withinTolerance ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {parsedPayload.currency} {reconReport.cashUpSummary.cashVarianceLocal}
                  </div>
                </div>
              </div>

              {/* Tank Mass Balance Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400 uppercase text-[11px]">
                      <th className="py-2 px-3">Tank</th>
                      <th className="py-2 px-3">Grade</th>
                      <th className="py-2 px-3 text-right">Dispensed (L)</th>
                      <th className="py-2 px-3 text-right">Book Stock (L)</th>
                      <th className="py-2 px-3 text-right">Actual Closing (L)</th>
                      <th className="py-2 px-3 text-right">Variance</th>
                      <th className="py-2 px-3 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {reconReport.tankResults.map((tk) => (
                      <tr key={tk.tankId}>
                        <td className="py-2 px-3 font-mono font-bold text-cyan-300">{tk.tankId}</td>
                        <td className="py-2 px-3 text-white">{tk.fuelGrade}</td>
                        <td className="py-2 px-3 text-right font-mono text-amber-300">
                          {tk.netDispensedLitres.toLocaleString()}
                        </td>
                        <td className="py-2 px-3 text-right font-mono">{tk.bookStockLitres.toLocaleString()}</td>
                        <td className="py-2 px-3 text-right font-mono">{tk.actualClosingLitres.toLocaleString()}</td>
                        <td className="py-2 px-3 text-right font-mono font-bold">
                          {tk.varianceLitres} L ({tk.variancePercent}%)
                        </td>
                        <td className="py-2 px-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-black ${
                              tk.status === 'COMPLIANT'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {tk.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {reconReport.generatedNcrs.length > 0 && (
                <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/50 text-xs text-rose-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 flex-shrink-0" />
                  <span>
                    {reconReport.generatedNcrs.length} Non-Conformance Report(s) automatically created and routed to Pillar 4 (Executive Audit &amp; NCRs).
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {activeSubTab === 'varianceEngine' && (
        <div className="space-y-6">
          {/* Step 3: Shift Handover Closure (Decoupled from Variance Investigation Resolution) */}
          <div
            data-testid="shift-handover-signoff-panel"
            className="p-6 rounded-3xl bg-slate-900 border border-amber-500/40 space-y-4 shadow-xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-black text-white flex items-center gap-2">
                  <ClipboardCheck className="w-5 h-5 text-amber-400" />
                  Step 3: Review Variance Status &amp; Sign Off Shift Handover
                </h3>
                <p className="text-xs text-slate-300">
                  Closing a shift handover with an open discrepancy emits{' '}
                  <code className="text-amber-300 font-mono">VARIANCE_OPEN_INVESTIGATION</code>. It never emits{' '}
                  <code className="text-emerald-300 font-mono">VARIANCE_RESOLVED</code> until an authorized supervisor completes investigation sign-off below.
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-black ${
                  step3Badge === 'Open Investigation Required'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                }`}
              >
                {step3Badge}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="text-slate-300 font-bold block mb-1">
                  Handover Sign-Off Cashier / Manager
                </label>
                <input
                  type="text"
                  data-testid="handover-owner-input"
                  value={handoverActor}
                  onChange={(e) => setHandoverActor(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="text-slate-300 font-bold block mb-1">
                  Assigned Investigation Owner (If Discrepant)
                </label>
                <input
                  type="text"
                  data-testid="investigation-owner-input"
                  value={assignedInvestigator}
                  onChange={(e) => setAssignedInvestigator(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-amber-200"
                />
              </div>
              <div>
                <label className="text-slate-300 font-bold block mb-1">Handover Notes</label>
                <input
                  type="text"
                  value={handoverNote}
                  onChange={(e) => setHandoverNote(e.target.value)}
                  placeholder="Optional shift handover notes..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-testid="close-shift-handover-btn"
                onClick={() => void handleCloseShiftHandover()}
                className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-2 transition"
              >
                <Lock className="w-4 h-4" />
                <span>Close Shift Handover (Audit Ledger)</span>
              </button>
              {reconReport && (
                <span className="text-xs font-mono text-slate-300">
                  Active Reconciliation: {reconReport.shiftId} • {reconReport.overallStatus}
                </span>
              )}
            </div>

            {step3Message && (
              <div
                data-testid="step3-handover-status"
                className={`p-3 rounded-xl border text-xs font-bold ${
                  step3Message.ok
                    ? 'bg-emerald-950/50 border-emerald-500/50 text-emerald-200'
                    : 'bg-amber-950/60 border-amber-500 text-amber-200'
                }`}
              >
                {step3Message.text}
              </div>
            )}
          </div>

          {/* Separate Authorized Supervisor Variance Investigation Sign-Off */}
          <div
            data-testid="variance-investigation-panel"
            className="p-6 rounded-3xl bg-slate-900 border border-emerald-500/40 space-y-4 shadow-xl"
          >
            <div className="border-b border-slate-800 pb-3">
              <h4 className="text-base font-black text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
                Supervisor Variance Investigation Sign-Off ({openInvestigations.length} Open)
              </h4>
              <p className="text-xs text-slate-300">
                Only an authorized supervisor completing root-cause verification here transitions{' '}
                <code className="text-amber-300 font-mono">VARIANCE_OPEN_INVESTIGATION</code> to{' '}
                <code className="text-emerald-300 font-mono">VARIANCE_RESOLVED</code>.
              </p>
            </div>

            {openInvestigations.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="text-slate-300 font-bold block mb-1">
                    Authorized Supervisor Name
                  </label>
                  <input
                    type="text"
                    data-testid="supervisor-name-input"
                    value={supervisorName}
                    onChange={(e) => setSupervisorName(e.target.value)}
                    placeholder="e.g. D. Tharmen (Sec 16.2)"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="text-slate-300 font-bold block mb-1">
                    Verified Root Cause
                  </label>
                  <input
                    type="text"
                    data-testid="supervisor-root-cause-input"
                    value={supervisorRootCause}
                    onChange={(e) => setSupervisorRootCause(e.target.value)}
                    placeholder="e.g. Thermal expansion offset verified"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
                <div>
                  <label className="text-slate-300 font-bold block mb-1">
                    Corrective Action Taken
                  </label>
                  <input
                    type="text"
                    data-testid="supervisor-corrective-input"
                    value={supervisorCorrective}
                    onChange={(e) => setSupervisorCorrective(e.target.value)}
                    placeholder="e.g. Dispenser meter calibrated"
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                  />
                </div>
              </div>
            )}

            <div className="space-y-2.5 text-xs">
              {handoverRecords.length === 0 ? (
                <p className="text-slate-400">
                  No shift handovers recorded yet in this session.
                </p>
              ) : (
                handoverRecords.map((rec) => (
                  <div
                    key={rec.id}
                    data-testid="handover-ledger-record"
                    className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-2 ${
                      rec.followUpStatus === 'OPEN_INVESTIGATION'
                        ? 'bg-amber-950/30 border-amber-500/50'
                        : 'bg-slate-950 border-emerald-500/30'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="font-mono font-black text-white">
                        {rec.id} • {rec.shiftId} ({rec.siteCode})
                      </div>
                      <div className="text-slate-300">
                        Event: <strong className="font-mono text-cyan-300">{rec.eventType}</strong> • Status:{' '}
                        <strong>{rec.followUpStatus}</strong> • Owner: {rec.assignedOwner} • Variance:{' '}
                        {rec.varianceLitres} L / {rec.currency} {rec.varianceValueLocal}
                      </div>
                      {rec.resolvedBySupervisor && (
                        <div className="text-emerald-300 text-[11px]">
                          Resolved by {rec.resolvedBySupervisor}: {rec.resolutionRootCause}
                        </div>
                      )}
                    </div>
                    {rec.followUpStatus === 'OPEN_INVESTIGATION' && (
                      <button
                        type="button"
                        data-testid="supervisor-resolve-variance-btn"
                        onClick={() => void handleResolveInvestigation(rec.id)}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs transition"
                      >
                        Complete Investigation &amp; Mark VARIANCE_RESOLVED
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            {auditEvents.length > 0 && (
              <div
                data-testid="audit-event-trail"
                className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-1.5 text-[11px] font-mono"
              >
                <div className="font-black text-slate-300 uppercase">
                  Immutable Audit Event Trail ({auditEvents.length})
                </div>
                {auditEvents.slice(0, 6).map((evt) => (
                  <div key={evt.id} className="text-slate-200 flex flex-wrap justify-between gap-2">
                    <span>
                      <strong className="text-amber-300">{evt.eventType}</strong> — {evt.details}
                    </span>
                    <span className="text-slate-400">SHA-256: {evt.sha256Signature.slice(0, 12)}...</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <WetstockManagementModule
            lang={lang}
            onNavigateTab={onNavigateTarget}
            onOpenStatutoryModal={onOpenStatutoryModal}
            onOpenCertModal={onOpenCertModal}
          />
        </div>
      )}
    </div>
  );
};
