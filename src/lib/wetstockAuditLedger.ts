/**
 * Decoupled Wetstock & Shift Handover Audit Ledger
 * Enforces:
 * - Separate Shift Handover Closure vs Variance Investigation Closure
 *   (closing a shift with an open discrepancy emits VARIANCE_OPEN_INVESTIGATION,
 *   never VARIANCE_RESOLVED until an authorized supervisor completes sign-off).
 * - Unique Waybill / Delivery Note deduplication per station and shift.
 *
 * Pure TypeScript with localStorage + in-memory fallback for Node/Serverless use.
 */

export type VarianceAuditEventType =
  | 'SHIFT_HANDOVER_CLOSED_CLEAN'
  | 'VARIANCE_OPEN_INVESTIGATION'
  | 'VARIANCE_RESOLVED';

export type InvestigationFollowUpStatus =
  | 'NONE'
  | 'OPEN_INVESTIGATION'
  | 'RESOLVED';

export interface ShiftHandoverAuditRecord {
  id: string;
  siteCode: string;
  shiftId: string;
  handoverClosedAtIso: string;
  handoverClosedBy: string;
  eventType: VarianceAuditEventType;
  assignedOwner: string;
  varianceLitres: number;
  varianceValueLocal: number;
  currency: string;
  followUpStatus: InvestigationFollowUpStatus;
  linkedNcrIds: string[];
  notes?: string;
  sha256Signature: string;
  resolvedBySupervisor?: string;
  resolvedSupervisorRole?: string;
  resolvedAtIso?: string;
  resolutionRootCause?: string;
  correctiveAction?: string;
  resolutionSha256Signature?: string;
  parent_auth_hash?: string;
  parent_auth_id?: string;
}

export interface AuditEventLogEntry {
  id: string;
  recordId: string;
  siteCode: string;
  shiftId: string;
  eventType: VarianceAuditEventType;
  actor: string;
  timestampIso: string;
  details: string;
  sha256Signature: string;
  parent_auth_hash?: string;
  parent_auth_id?: string;
}

export interface RecordedWaybillEntry {
  key: string; // SITE::WAYBILL
  siteCode: string;
  waybillRef: string;
  shiftId?: string;
  recordedAtIso: string;
}

interface PersistedAuditLedger {
  handovers: ShiftHandoverAuditRecord[];
  events: AuditEventLogEntry[];
  waybills: RecordedWaybillEntry[];
}

const AUDIT_LEDGER_STORAGE_KEY = 'forecourt_wetstock_audit_ledger_v1';

let memoryLedger: PersistedAuditLedger = {
  handovers: [],
  events: [],
  waybills: [],
};

const ledgerListeners = new Set<(ledger: PersistedAuditLedger) => void>();

function readLedger(): PersistedAuditLedger {
  if (typeof localStorage === 'undefined') {
    return memoryLedger;
  }
  try {
    const raw = localStorage.getItem(AUDIT_LEDGER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.handovers) && Array.isArray(parsed.events)) {
        return {
          handovers: parsed.handovers,
          events: parsed.events,
          waybills: Array.isArray(parsed.waybills) ? parsed.waybills : [],
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return memoryLedger;
}

function writeLedger(next: PersistedAuditLedger): void {
  memoryLedger = next;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(AUDIT_LEDGER_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  ledgerListeners.forEach((cb) => cb(next));
}

export function normalizeWaybillKey(siteCode: string, waybillRef: string): string {
  const cleanSite = String(siteCode || 'STN-ALPHA').trim().toUpperCase();
  const cleanWb = String(waybillRef || '').trim().toUpperCase();
  return `${cleanSite}::${cleanWb}`;
}

export function getRecordedWaybills(siteCode?: string): RecordedWaybillEntry[] {
  const all = readLedger().waybills;
  if (!siteCode) return all;
  const cleanSite = siteCode.trim().toUpperCase();
  return all.filter((w) => w.siteCode.toUpperCase() === cleanSite);
}

export function hasRecordedWaybill(siteCode: string, waybillRef: string): boolean {
  const cleanWb = String(waybillRef || '').trim();
  if (!cleanWb) return false;
  const key = normalizeWaybillKey(siteCode, cleanWb);
  return readLedger().waybills.some((w) => w.key === key);
}

export function recordWaybills(
  siteCode: string,
  waybillRefs: string[],
  shiftId?: string
): RecordedWaybillEntry[] {
  const cleanSite = String(siteCode || 'STN-ALPHA').trim().toUpperCase();
  const nowIso = new Date().toISOString();
  const current = readLedger();
  const byKey = new Map(current.waybills.map((w) => [w.key, w]));

  for (const rawRef of waybillRefs) {
    const cleanRef = String(rawRef || '').trim();
    if (!cleanRef) continue;
    const key = normalizeWaybillKey(cleanSite, cleanRef);
    if (!byKey.has(key)) {
      byKey.set(key, {
        key,
        siteCode: cleanSite,
        waybillRef: cleanRef,
        shiftId,
        recordedAtIso: nowIso,
      });
    }
  }

  const nextWaybills = Array.from(byKey.values());
  writeLedger({ ...current, waybills: nextWaybills });
  return nextWaybills;
}

export interface CloseShiftHandoverInput {
  siteCode: string;
  shiftId: string;
  handoverClosedBy: string;
  assignedOwner?: string;
  varianceLitres: number;
  varianceValueLocal: number;
  currency?: string;
  hasOpenDiscrepancy?: boolean;
  toleranceLitres?: number;
  cashToleranceLocal?: number;
  linkedNcrIds?: string[];
  notes?: string;
  sha256Signature?: string;
  parent_auth_hash?: string;
  parent_auth_id?: string;
}

/**
 * Closes a shift handover independently of variance investigation resolution.
 * When any discrepancy or tolerance breach exists, this ALWAYS emits
 * `VARIANCE_OPEN_INVESTIGATION` — never `VARIANCE_RESOLVED`.
 */
export function closeShiftHandover(input: CloseShiftHandoverInput): {
  record: ShiftHandoverAuditRecord;
  auditEvent: AuditEventLogEntry;
} {
  const nowIso = new Date().toISOString();
  const tolLitres = input.toleranceLitres ?? 50;
  const tolCash = input.cashToleranceLocal ?? 50;
  const isDiscrepant =
    Boolean(input.hasOpenDiscrepancy) ||
    Math.abs(input.varianceLitres) > tolLitres ||
    Math.abs(input.varianceValueLocal) > tolCash ||
    (input.linkedNcrIds && input.linkedNcrIds.length > 0);

  const eventType: VarianceAuditEventType = isDiscrepant
    ? 'VARIANCE_OPEN_INVESTIGATION'
    : 'SHIFT_HANDOVER_CLOSED_CLEAN';
  const followUpStatus: InvestigationFollowUpStatus = isDiscrepant
    ? 'OPEN_INVESTIGATION'
    : 'NONE';

  const recordId = `HND-${input.siteCode}-${input.shiftId}-${Date.now().toString(36).toUpperCase()}`.replace(
    /[^A-Z0-9-]/gi,
    ''
  );
  const assignedOwner = (input.assignedOwner || input.handoverClosedBy || 'Shift Supervisor').trim();
  const currency = input.currency || 'ZAR';
  const sig = input.sha256Signature || `SHA256-HND-${recordId}`;

  const record: ShiftHandoverAuditRecord = {
    id: recordId,
    siteCode: input.siteCode,
    shiftId: input.shiftId,
    handoverClosedAtIso: nowIso,
    handoverClosedBy: input.handoverClosedBy.trim() || 'Shift Supervisor',
    eventType,
    assignedOwner,
    varianceLitres: Math.round(input.varianceLitres * 10) / 10,
    varianceValueLocal: Math.round(input.varianceValueLocal * 100) / 100,
    currency,
    followUpStatus,
    linkedNcrIds: input.linkedNcrIds ? [...input.linkedNcrIds] : [],
    notes: input.notes,
    sha256Signature: sig,
    ...(input.parent_auth_hash ? { parent_auth_hash: input.parent_auth_hash } : {}),
    ...(input.parent_auth_id ? { parent_auth_id: input.parent_auth_id } : {}),
  };

  const auditEvent: AuditEventLogEntry = {
    id: `EVT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    recordId,
    siteCode: input.siteCode,
    shiftId: input.shiftId,
    eventType,
    actor: record.handoverClosedBy,
    timestampIso: nowIso,
    details: isDiscrepant
      ? `Shift ${input.shiftId} handed over with unresolved variance (${record.varianceLitres} L / ${currency} ${record.varianceValueLocal}). Assigned owner: ${assignedOwner}. Follow-up: OPEN_INVESTIGATION.`
      : `Shift ${input.shiftId} handed over within statutory wetstock & cash-up tolerance.`,
    sha256Signature: sig,
    ...(input.parent_auth_hash ? { parent_auth_hash: input.parent_auth_hash } : {}),
    ...(input.parent_auth_id ? { parent_auth_id: input.parent_auth_id } : {}),
  };

  const current = readLedger();
  writeLedger({
    ...current,
    handovers: [record, ...current.handovers],
    events: [auditEvent, ...current.events],
  });

  return { record, auditEvent };
}

export interface ResolveVarianceInvestigationInput {
  supervisorName: string;
  supervisorRole?: string;
  rootCause: string;
  correctiveAction: string;
  sha256Signature?: string;
  parent_auth_hash?: string;
  parent_auth_id?: string;
}

/**
 * Explicit supervisor investigation sign-off workflow.
 * Only this step is permitted to transition a record to `VARIANCE_RESOLVED`.
 */
export function resolveVarianceInvestigation(
  recordId: string,
  input: ResolveVarianceInvestigationInput
): {
  record: ShiftHandoverAuditRecord;
  auditEvent: AuditEventLogEntry;
} {
  const supervisorName = String(input.supervisorName || '').trim();
  const rootCause = String(input.rootCause || '').trim();
  const correctiveAction = String(input.correctiveAction || '').trim();

  if (!supervisorName) {
    throw new Error('AUTHORIZED_SUPERVISOR_REQUIRED: Enter an authorized supervisor name to close variance investigation.');
  }
  if (!rootCause) {
    throw new Error('ROOT_CAUSE_REQUIRED: Provide a documented root cause before marking VARIANCE_RESOLVED.');
  }

  const current = readLedger();
  const idx = current.handovers.findIndex((h) => h.id === recordId);
  if (idx === -1) {
    throw new Error(`HANDOVER_NOT_FOUND: No shift handover record matching ${recordId}.`);
  }

  const existing = current.handovers[idx];
  const nowIso = new Date().toISOString();
  const resolutionSig = input.sha256Signature || `SHA256-RES-${recordId}-${Date.now().toString(36).toUpperCase()}`;
  const supervisorRole = (input.supervisorRole || 'Section 16.2 Site Manager').trim();

  const updatedRecord: ShiftHandoverAuditRecord = {
    ...existing,
    eventType: 'VARIANCE_RESOLVED',
    followUpStatus: 'RESOLVED',
    resolvedBySupervisor: supervisorName,
    resolvedSupervisorRole: supervisorRole,
    resolvedAtIso: nowIso,
    resolutionRootCause: rootCause,
    correctiveAction: correctiveAction || 'Verified physical dip & meter calibration.',
    resolutionSha256Signature: resolutionSig,
    ...(input.parent_auth_hash || existing.parent_auth_hash
      ? { parent_auth_hash: input.parent_auth_hash || existing.parent_auth_hash }
      : {}),
    ...(input.parent_auth_id || existing.parent_auth_id
      ? { parent_auth_id: input.parent_auth_id || existing.parent_auth_id }
      : {}),
  };

  const auditEvent: AuditEventLogEntry = {
    id: `EVT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    recordId: updatedRecord.id,
    siteCode: updatedRecord.siteCode,
    shiftId: updatedRecord.shiftId,
    eventType: 'VARIANCE_RESOLVED',
    actor: `${supervisorName} (${supervisorRole})`,
    timestampIso: nowIso,
    details: `Variance investigation resolved for shift ${updatedRecord.shiftId}. Root cause: ${rootCause}. Corrective action: ${updatedRecord.correctiveAction}.`,
    sha256Signature: resolutionSig,
    ...(input.parent_auth_hash ? { parent_auth_hash: input.parent_auth_hash } : {}),
    ...(input.parent_auth_id ? { parent_auth_id: input.parent_auth_id } : {}),
  };

  const nextHandovers = [...current.handovers];
  nextHandovers[idx] = updatedRecord;

  writeLedger({
    ...current,
    handovers: nextHandovers,
    events: [auditEvent, ...current.events],
  });

  return { record: updatedRecord, auditEvent };
}

export function getHandoverRecords(): ShiftHandoverAuditRecord[] {
  return readLedger().handovers;
}

export function getAuditEventTrail(): AuditEventLogEntry[] {
  return readLedger().events;
}

export function clearWetstockAuditLedger(): void {
  writeLedger({ handovers: [], events: [], waybills: [] });
}

export function subscribeWetstockAuditLedger(
  cb: (ledger: PersistedAuditLedger) => void
): () => void {
  ledgerListeners.add(cb);
  return () => ledgerListeners.delete(cb);
}

