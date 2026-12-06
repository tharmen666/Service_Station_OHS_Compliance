import { createHash } from 'node:crypto';
import {
  extractPayloadWaybills,
  mergeShiftPayloadsOrderIndependent,
  ShiftReconciliationPayload,
  validateWebhookPayload,
} from '../src/lib/pos-ingestion-adapter';
import { reconcileShift } from '../src/lib/wetstock-engine';

interface StationShiftState {
  waybills: Set<string>;
  mergedPayload: ShiftReconciliationPayload | null;
}

const stationShiftStore = new Map<string, StationShiftState>();

export function resetPosIngestStore(siteCode?: string): void {
  if (!siteCode) {
    stationShiftStore.clear();
    return;
  }
  const prefix = `${siteCode.trim().toUpperCase()}::`;
  for (const key of Array.from(stationShiftStore.keys())) {
    if (key.startsWith(prefix)) {
      stationShiftStore.delete(key);
    }
  }
}

function getOrCreateShiftState(siteCode: string, shiftId: string): StationShiftState {
  const key = `${siteCode.trim().toUpperCase()}::${shiftId.trim().toUpperCase()}`;
  let cur = stationShiftStore.get(key);
  if (!cur) {
    cur = { waybills: new Set<string>(), mergedPayload: null };
    stationShiftStore.set(key, cur);
  }
  return cur;
}

function getAllStationWaybills(siteCode: string): Set<string> {
  const prefix = `${siteCode.trim().toUpperCase()}::`;
  const all = new Set<string>();
  for (const [k, state] of stationShiftStore.entries()) {
    if (k.startsWith(prefix)) {
      for (const wb of state.waybills) {
        all.add(wb);
      }
    }
  }
  return all;
}

function send(res: any, status: number, payload: unknown) {
  if (res && typeof res.status === 'function') {
    return res.status(status).json(payload);
  }
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function getHeader(req: any, name: string): string {
  const headers = req?.headers || {};
  const direct = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(direct)) return String(direct[0] || '').trim();
  return direct ? String(direct).trim() : '';
}

function isAuthorizedApiKey(
  apiKey: string,
  tenantId: string
): { ok: boolean; authMode: 'configured-key' | 'sandbox-demo' } {
  if (!apiKey) return { ok: false, authMode: 'sandbox-demo' };

  const configuredJson = process.env.POS_INGEST_API_KEYS;
  const singleConfiguredKey = process.env.POS_INGEST_API_KEY;

  if (configuredJson) {
    try {
      const map = JSON.parse(configuredJson) as Record<string, string>;
      if (map[tenantId] && map[tenantId] === apiKey) {
        return { ok: true, authMode: 'configured-key' };
      }
      return { ok: false, authMode: 'configured-key' };
    } catch {
      return { ok: false, authMode: 'configured-key' };
    }
  }

  if (singleConfiguredKey) {
    return { ok: apiKey === singleConfiguredKey, authMode: 'configured-key' };
  }

  // Sandbox/Demo fallback when no production API key env var is configured
  const expectedDemoKey = `DEMO-POS-KEY-${(tenantId || 'STN-ALPHA').toUpperCase()}`;
  if (apiKey === expectedDemoKey || apiKey === 'DEMO-POS-KEY-STN-ALPHA') {
    return { ok: true, authMode: 'sandbox-demo' };
  }
  return { ok: false, authMode: 'sandbox-demo' };
}

export default async function posIngestHandler(req: any, res: any) {
  if (req.method !== 'POST') {
    return send(res, 405, { success: false, error: 'Method Not Allowed. Use POST.' });
  }

  const tenantId = (getHeader(req, 'x-tenant-id') || 'STN-ALPHA').trim();
  const bearer = getHeader(req, 'authorization').replace(/^Bearer\s+/i, '').trim();
  const apiKey = getHeader(req, 'x-api-key') || bearer;

  const auth = isAuthorizedApiKey(apiKey, tenantId);
  if (!auth.ok) {
    return send(res, 401, {
      success: false,
      error: 'Unauthorized: valid x-api-key (or Bearer token) for tenant is required.',
    });
  }

  try {
    let body = req.body;
    if (typeof body === 'string') {
      body = body.trim() ? JSON.parse(body) : {};
    }

    if (body && body.resetShiftState === true) {
      resetPosIngestStore(tenantId);
      if (!body.rawContent && !Array.isArray(body.tankReadings)) {
        return send(res, 200, { success: true, reset: true, tenantId });
      }
    }

    const existingStationWaybills = getAllStationWaybills(tenantId);
    const validation = validateWebhookPayload(body, {
      expectedSiteCode: tenantId,
      existingWaybills: existingStationWaybills,
    });

    if (!validation.valid || !validation.payload) {
      const status =
        validation.code === 'DUPLICATE_WAYBILL'
          ? 409
          : validation.code === 'STATION_ID_MISMATCH' ||
              validation.code === 'INVALID_TANK_BOUNDS' ||
              validation.code === 'INVALID_STRAPPING_TABLE'
            ? 422
            : 400;

      return send(res, status, {
        success: false,
        code: validation.code || 'INVALID_PAYLOAD',
        error: validation.errors[0] || 'Invalid POS shift ingestion payload.',
        errors: validation.errors,
        ...(validation.duplicateWaybills
          ? { duplicateWaybills: validation.duplicateWaybills }
          : {}),
      });
    }

    const validatedPayload: ShiftReconciliationPayload = {
      ...validation.payload,
      siteCode: tenantId,
    };

    const shiftState = getOrCreateShiftState(tenantId, validatedPayload.shiftId);
    const explicitPrior =
      body && body.existingPayload && typeof body.existingPayload === 'object'
        ? (body.existingPayload as ShiftReconciliationPayload)
        : shiftState.mergedPayload;

    const shouldMerge = body?.mergeWithExisting !== false;
    const canonicalPayload = shouldMerge
      ? mergeShiftPayloadsOrderIndependent(explicitPrior, validatedPayload)
      : validatedPayload;

    const reconciliation = reconcileShift(canonicalPayload);

    // Record accepted waybills & merged shift state only after all validations and reconciliation succeed
    for (const wb of extractPayloadWaybills(validatedPayload)) {
      shiftState.waybills.add(wb.toUpperCase());
    }
    shiftState.mergedPayload = canonicalPayload;

    const totalVarianceLitres = Math.round(
      reconciliation.tankResults.reduce((s, tk) => s + tk.varianceLitres, 0) * 10
    ) / 10;
    const hasOpenDiscrepancy =
      reconciliation.overallStatus !== 'COMPLIANT' ||
      !reconciliation.cashUpSummary.withinTolerance ||
      reconciliation.generatedNcrs.length > 0;

    // Decoupled audit event: shifts closing with discrepancies NEVER emit VARIANCE_RESOLVED
    const auditEventType = hasOpenDiscrepancy
      ? 'VARIANCE_OPEN_INVESTIGATION'
      : 'SHIFT_HANDOVER_CLOSED_CLEAN';

    const sha256Digest = createHash('sha256')
      .update(JSON.stringify({ canonicalPayload, reconciliation, auditEventType }))
      .digest('hex');

    return send(res, 200, {
      success: true,
      ingestionId: canonicalPayload.ingestionId,
      tenantId: canonicalPayload.siteCode,
      authMode: auth.authMode,
      sha256Digest,
      receivedAt: new Date().toISOString(),
      auditEventType,
      followUpStatus: hasOpenDiscrepancy ? 'OPEN_INVESTIGATION' : 'NONE',
      assignedOwner: canonicalPayload.cashierOrSupervisor || 'Shift Supervisor',
      varianceLitres: totalVarianceLitres,
      varianceValueLocal: reconciliation.cashUpSummary.cashVarianceLocal,
      payload: canonicalPayload,
      reconciliation,
    });
  } catch (err: any) {
    if (err instanceof SyntaxError) {
      return send(res, 400, { success: false, error: 'Request body must be valid JSON.' });
    }
    const msg = String(err?.message || '');
    if (
      msg.includes('INVALID_TANK_BOUNDS') ||
      msg.includes('INVALID_STRAPPING_TABLE') ||
      msg.includes('STATION_ID_MISMATCH')
    ) {
      return send(res, 422, {
        success: false,
        code: msg.split(':')[0],
        error: msg,
        errors: [msg],
      });
    }
    return send(res, 500, {
      success: false,
      error: 'Failed to process POS shift ingestion payload.',
    });
  }
}
