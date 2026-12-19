/**
 * Zero Trust System Authorization / Genesis ATO Layer (G.E.A.R. Moment-of-Decision Charter)
 * Platform: Service Station Enterprise
 *
 * Implements:
 * - Immutable, SHA-256 hash-chained SystemAuthorizationRecord ledger (canonical sorted JSON)
 * - Deterministic active governance configuration fingerprinting
 * - Cold-start verifiable Genesis Demo block (ATO-SSE-GENESIS-0001 / DEMO_SEED_AUTHORIZATION)
 * - Fail-closed verification & execution gate (AUTHORIZATION_REQUIRED_OR_DRIFTED)
 * - Blocked execution audit logging (AUTHORIZATION_EXECUTION_BLOCKED)
 * - Lifecycle actions: issueSupersedingAuthorization, revokeAuthorization, reauthorizeCharter
 * - Section 0 export anchor builder
 *
 * Zero external dependencies: uses native Web Crypto API (globalThis.crypto.subtle).
 */

import { GOVERNANCE_POLICY_VERSION } from '../governance/policy';

export const ATO_PLATFORM_NAME = 'Service Station Enterprise';
export const ATO_APP_VERSION = '1.1.0';
export const ATO_GENESIS_AUTH_ID = 'ATO-SSE-GENESIS-0001';
export const ATO_DEMO_SEED_LABEL = 'DEMO_SEED_AUTHORIZATION';

export const ATO_CHAIN_STORAGE_KEY = 'forecourt_gear_ato_chain_v1';
export const ATO_AUDIT_LOG_STORAGE_KEY = 'forecourt_gear_ato_audit_log_v1';

export const DEFAULT_PROHIBITED_ACTIONS = [
  'AUTONOMOUS_INCIDENT_SIGNOFF',
  'BYPASS_CERTIFICATE_QUIZ_GATE',
  'OVERWRITE_SEALED_SHIFT_IN_PLACE',
  'UNCITED_STATUTORY_ADVICE',
  'UNAPPROVED_EXTERNAL_PII_EGRESS',
] as const;

export type AuthorizationStatus = 'ACTIVE' | 'SUPERSEDED' | 'REVOKED';

export type AuthorizationFailureReason =
  | 'MISSING'
  | 'EXPIRED'
  | 'REVOKED'
  | 'TAMPERED'
  | 'CONFIG_DRIFT';

export type GatedComplianceAction =
  | 'CERTIFICATE_ISSUANCE'
  | 'CERTIFICATE_SUPERVISOR_VERIFICATION'
  | 'NCR_COMPLIANCE_SIGNOFF'
  | 'SHIFT_HANDOVER_SEAL'
  | 'VARIANCE_INVESTIGATION_SIGNOFF'
  | 'SHIFT_ROLLOVER_SEAL'
  | 'AUDIT_PACK_EXPORT';

export interface AuthorizationApprover {
  full_name: string;
  role: string;
  credential_ref: string;
  approved_at_utc: string;
}

export interface AuthorizationPermittedScope {
  allowed_regions: string[];
  allowed_actions: string[];
  hard_limits: string[];
}

export interface EvidenceManifestEntry {
  artifact: string;
  summary: string;
  sha256: string;
}

export interface SystemAuthorizationRecord {
  auth_id: string;
  platform: string;
  version: string;
  status: AuthorizationStatus;
  is_demo_seed: boolean;
  seed_label?: string;
  effective_from_utc: string;
  expires_at_utc: string;
  approver: AuthorizationApprover;
  permitted_scope: AuthorizationPermittedScope;
  prohibited_actions: string[];
  evidence_manifest: EvidenceManifestEntry[];
  config_fingerprint_sha256: string;
  prev_auth_hash: string;
  record_hash: string;
  created_at_utc: string;
  revocation_reason?: string;
}

export interface ActiveGovernanceConfig {
  allowed_regions: string[];
  supported_languages: string[];
  statutory_citation_packs: string[];
  certificate_pass_threshold_pct: number;
  quiz_timer_60s_enforced: boolean;
  video_watch_gate_min_pct: number;
  popia_data_minimisation_enforced: boolean;
  nelly_advisory_only_boundary: boolean;
  wetstock_daily_variance_tolerance_pct: number;
  wetstock_sir_30day_drift_tolerance_pct: number;
  shift_seal_immutable_append_only: boolean;
  governance_policy_version: string;
}

export interface AuthorizationVerificationResult {
  valid: boolean;
  reason?: AuthorizationFailureReason;
  active_auth_id: string | null;
  active_auth_hash: string | null;
  config_match: boolean;
  chain_intact: boolean;
  active_record?: SystemAuthorizationRecord | null;
}

export type AuthorizationAuditEventType =
  | 'AUTHORIZATION_GENESIS_SEEDED'
  | 'AUTHORIZATION_SUPERSEDED'
  | 'AUTHORIZATION_REVOKED'
  | 'AUTHORIZATION_EXECUTION_BLOCKED'
  | 'AUTHORIZATION_REAUTHORIZED';

export interface AuthorizationAuditLogEntry {
  id: string;
  event_type: AuthorizationAuditEventType;
  action?: string;
  reason?: AuthorizationFailureReason;
  actor: string;
  active_auth_id: string | null;
  active_auth_hash: string | null;
  details: string;
  timestamp_utc: string;
}

export class AuthorizationGateError extends Error {
  public readonly code = 'AUTHORIZATION_REQUIRED_OR_DRIFTED';
  public readonly reason: AuthorizationFailureReason;
  public readonly action: string;
  public readonly activeAuthId: string | null;

  constructor(
    reason: AuthorizationFailureReason,
    action: string,
    activeAuthId: string | null = null,
    detail?: string
  ) {
    super(
      `AUTHORIZATION_REQUIRED_OR_DRIFTED (${reason}): Action "${action}" blocked by Zero Trust System Charter gate.${detail ? ` ${detail}` : ''}`
    );
    this.name = 'AuthorizationGateError';
    this.reason = reason;
    this.action = action;
    this.activeAuthId = activeAuthId;
  }
}

export interface CharterSnapshot {
  chain: SystemAuthorizationRecord[];
  verification: AuthorizationVerificationResult;
  auditLog: AuthorizationAuditLogEntry[];
}

export interface AtoAnchorSummary {
  authId: string;
  parentAuthHash: string;
  configFingerprint?: string;
  approverName?: string;
  approverRole?: string;
  effectiveFromUtc?: string;
  expiresAtUtc?: string;
  isDemoSeed?: boolean;
}

const DEFAULT_ALLOWED_REGIONS = ['ZA', 'KE', 'TZ', 'UG', 'GH'];
const DEFAULT_SUPPORTED_LANGUAGES = ['en', 'sw', 'zu', 'st', 'af', 'xh'];
const DEFAULT_ALLOWED_ACTIONS = [
  'ADVISORY_STATUTORY_GUIDANCE',
  'TRAINING_ASSESSMENT_DELIVERY',
  'CERTIFICATE_ISSUANCE_GATED',
  'SHIFT_RECONCILIATION_DETERMINISTIC',
  'SHIFT_HANDOVER_SEAL_APPEND_ONLY',
  'NCR_COMPLIANCE_TRACKING',
  'AUDIT_PACK_EXPORT_SIGNED',
];
const DEFAULT_HARD_LIMITS = [
  'Certificate pass threshold >= 80% with 60s quiz timer and >= 90% video watch gate',
  'Nelly AI strictly advisory-only; zero autonomous statutory sign-offs',
  'Daily wetstock variance tolerance ±0.5% and 30-day SIR drift ±1.0%',
  'Sealed shifts and closed NCRs are append-only with SHA-256 chain anchors',
  'POPIA data minimisation enforced (role titles / codes over personal IDs)',
];

// In-memory state fallback for Node/Serverless contexts without localStorage
let memoryChain: SystemAuthorizationRecord[] = [];
let memoryAuditLog: AuthorizationAuditLogEntry[] = [];
let cachedSnapshot: CharterSnapshot | null = null;
const charterListeners = new Set<(snapshot: CharterSnapshot) => void>();

/**
 * Canonical JSON serialization: recursively sorts object keys, omits undefined values, zero whitespace.
 */
export function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${canonicalStringify(obj[k])}`)
    .join(',')}}`;
}

/**
 * Computes lowercase 64-char SHA-256 hex digest using native Web Crypto API.
 */
export async function sha256Hex(input: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto (crypto.subtle) is unavailable for SHA-256 charter verification.');
  }
  const bytes = new TextEncoder().encode(input);
  const digest = await subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Returns the live active governance configuration derived from repository statutory rules.
 */
export function getLiveActiveGovernanceConfig(): ActiveGovernanceConfig {
  return {
    allowed_regions: [...DEFAULT_ALLOWED_REGIONS],
    supported_languages: [...DEFAULT_SUPPORTED_LANGUAGES],
    statutory_citation_packs: [
      'OHSA 85 of 1993',
      'Regulation R638',
      'SANS 10049',
      'SANS 10089-3',
      'SANS 10263',
    ],
    certificate_pass_threshold_pct: 80,
    quiz_timer_60s_enforced: true,
    video_watch_gate_min_pct: 90,
    popia_data_minimisation_enforced: true,
    nelly_advisory_only_boundary: true,
    wetstock_daily_variance_tolerance_pct: 0.5,
    wetstock_sir_30day_drift_tolerance_pct: 1.0,
    shift_seal_immutable_append_only: true,
    governance_policy_version: GOVERNANCE_POLICY_VERSION,
  };
}

/**
 * Computes deterministic SHA-256 fingerprint of the active governance config.
 */
export async function computeConfigFingerprint(
  activeConfig: ActiveGovernanceConfig = getLiveActiveGovernanceConfig()
): Promise<string> {
  return sha256Hex(canonicalStringify(activeConfig));
}

/**
 * Extracts immutable hashable fields of a SystemAuthorizationRecord.
 * Excludes `record_hash` and mutable lifecycle `status` so status transitions to
 * SUPERSEDED do not invalidate historical block hashes while any tamper breaks verification.
 */
export function extractImmutableRecordFields(
  record: Omit<SystemAuthorizationRecord, 'record_hash'> | SystemAuthorizationRecord
): Record<string, unknown> {
  return {
    auth_id: record.auth_id,
    platform: record.platform,
    version: record.version,
    is_demo_seed: record.is_demo_seed,
    ...(record.seed_label !== undefined ? { seed_label: record.seed_label } : {}),
    effective_from_utc: record.effective_from_utc,
    expires_at_utc: record.expires_at_utc,
    approver: {
      full_name: record.approver.full_name,
      role: record.approver.role,
      credential_ref: record.approver.credential_ref,
      approved_at_utc: record.approver.approved_at_utc,
    },
    permitted_scope: {
      allowed_regions: record.permitted_scope.allowed_regions,
      allowed_actions: record.permitted_scope.allowed_actions,
      hard_limits: record.permitted_scope.hard_limits,
    },
    prohibited_actions: record.prohibited_actions,
    evidence_manifest: record.evidence_manifest.map((item) => ({
      artifact: item.artifact,
      summary: item.summary,
      sha256: item.sha256,
    })),
    config_fingerprint_sha256: record.config_fingerprint_sha256,
    prev_auth_hash: record.prev_auth_hash,
    created_at_utc: record.created_at_utc,
    ...(record.revocation_reason !== undefined
      ? { revocation_reason: record.revocation_reason }
      : {}),
  };
}

/**
 * Computes deterministic SHA-256 record_hash over canonical sorted JSON.
 */
export async function computeRecordHash(
  record: Omit<SystemAuthorizationRecord, 'record_hash'> | SystemAuthorizationRecord
): Promise<string> {
  return sha256Hex(canonicalStringify(extractImmutableRecordFields(record)));
}

async function buildDefaultEvidenceManifest(
  activeConfig: ActiveGovernanceConfig
): Promise<EvidenceManifestEntry[]> {
  const [statutorySha, wetstockSha, popiaSha] = await Promise.all([
    sha256Hex(
      canonicalStringify({
        packs: activeConfig.statutory_citation_packs,
        pass_mark_pct: activeConfig.certificate_pass_threshold_pct,
        quiz_timer_60s: activeConfig.quiz_timer_60s_enforced,
        video_watch_gate_min_pct: activeConfig.video_watch_gate_min_pct,
      })
    ),
    sha256Hex(
      canonicalStringify({
        daily_tolerance_pct: activeConfig.wetstock_daily_variance_tolerance_pct,
        sir_30day_drift_pct: activeConfig.wetstock_sir_30day_drift_tolerance_pct,
        append_only_shift_seal: activeConfig.shift_seal_immutable_append_only,
      })
    ),
    sha256Hex(
      canonicalStringify({
        popia_minimisation: activeConfig.popia_data_minimisation_enforced,
        nelly_advisory_only: activeConfig.nelly_advisory_only_boundary,
        governance_policy_version: activeConfig.governance_policy_version,
      })
    ),
  ]);

  return [
    {
      artifact: 'statutory-citation-and-training-gate.json',
      summary:
        'Verified statutory packs (OHSA 85 of 1993, Reg R638, SANS 10049/10089-3/10263), 80% pass mark, 60s timer, 90% video watch gate.',
      sha256: statutorySha,
    },
    {
      artifact: 'deterministic-wetstock-guardrails.json',
      summary:
        'Deterministic mass-balance bounds, strapping monotonicity, ±0.5% daily & ±1.0% 30-day SIR thresholds, append-only shift sealing.',
      sha256: wetstockSha,
    },
    {
      artifact: 'popia-and-nelly-boundary-policy.json',
      summary: `POPIA data minimisation enforced and Nelly AI locked to advisory-only boundary under policy ${activeConfig.governance_policy_version}.`,
      sha256: popiaSha,
    },
  ];
}

function readChain(): SystemAuthorizationRecord[] {
  if (typeof localStorage === 'undefined') {
    return memoryChain;
  }
  try {
    const raw = localStorage.getItem(ATO_CHAIN_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return memoryChain;
}

function writeChain(chain: SystemAuthorizationRecord[]): void {
  memoryChain = chain;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(ATO_CHAIN_STORAGE_KEY, JSON.stringify(chain));
    } catch {
      // ignore storage errors
    }
  }
}

function readAuditLog(): AuthorizationAuditLogEntry[] {
  if (typeof localStorage === 'undefined') {
    return memoryAuditLog;
  }
  try {
    const raw = localStorage.getItem(ATO_AUDIT_LOG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return memoryAuditLog;
}

function writeAuditLog(entries: AuthorizationAuditLogEntry[]): void {
  memoryAuditLog = entries;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(ATO_AUDIT_LOG_STORAGE_KEY, JSON.stringify(entries));
    } catch {
      // ignore storage errors
    }
  }
}

function appendAuditEntry(entry: Omit<AuthorizationAuditLogEntry, 'id' | 'timestamp_utc'>): AuthorizationAuditLogEntry {
  const full: AuthorizationAuditLogEntry = {
    id: `ATO-EVT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    timestamp_utc: new Date().toISOString(),
    ...entry,
  };
  const next = [full, ...readAuditLog()].slice(0, 100);
  writeAuditLog(next);
  return full;
}

function emitSnapshot(
  chain: SystemAuthorizationRecord[],
  verification: AuthorizationVerificationResult
): CharterSnapshot {
  const snapshot: CharterSnapshot = {
    chain,
    verification,
    auditLog: readAuditLog(),
  };
  cachedSnapshot = snapshot;
  charterListeners.forEach((cb) => cb(snapshot));
  return snapshot;
}

export function subscribeCharterChange(cb: (snapshot: CharterSnapshot) => void): () => void {
  charterListeners.add(cb);
  return () => charterListeners.delete(cb);
}

export function getCachedAuthorizationSnapshot(): CharterSnapshot | null {
  return cachedSnapshot;
}

export function getCachedActiveAuthHash(): string | null {
  return cachedSnapshot?.verification.valid ? cachedSnapshot.verification.active_auth_hash : null;
}

export function getAuthorizationChain(): SystemAuthorizationRecord[] {
  return readChain();
}

export function getAuthorizationAuditLog(): AuthorizationAuditLogEntry[] {
  return readAuditLog();
}

export function clearCharterStateForTests(): void {
  writeChain([]);
  writeAuditLog([]);
  cachedSnapshot = null;
}

/**
 * Creates a verifiable Genesis Demo SystemAuthorizationRecord (ATO-SSE-GENESIS-0001).
 */
export async function createGenesisDemoAuthorization(
  activeConfig: ActiveGovernanceConfig = getLiveActiveGovernanceConfig(),
  nowUtc: Date = new Date()
): Promise<SystemAuthorizationRecord> {
  const effectiveFrom = new Date(nowUtc.getTime() - 60_000).toISOString();
  const expiresAt = new Date(nowUtc.getTime() + 180 * 24 * 60 * 60 * 1000).toISOString();
  const createdAt = nowUtc.toISOString();
  const configFingerprint = await computeConfigFingerprint(activeConfig);
  const evidenceManifest = await buildDefaultEvidenceManifest(activeConfig);

  const unsigned: Omit<SystemAuthorizationRecord, 'record_hash'> = {
    auth_id: ATO_GENESIS_AUTH_ID,
    platform: ATO_PLATFORM_NAME,
    version: ATO_APP_VERSION,
    status: 'ACTIVE',
    is_demo_seed: true,
    seed_label: ATO_DEMO_SEED_LABEL,
    effective_from_utc: effectiveFrom,
    expires_at_utc: expiresAt,
    approver: {
      full_name: 'Group HSE Governance Demo Seed',
      role: 'Interim Demo Authorizing Official',
      credential_ref: 'DEMO-SEED-ATO-001',
      approved_at_utc: createdAt,
    },
    permitted_scope: {
      allowed_regions: [...activeConfig.allowed_regions],
      allowed_actions: [...DEFAULT_ALLOWED_ACTIONS],
      hard_limits: [...DEFAULT_HARD_LIMITS],
    },
    prohibited_actions: [...DEFAULT_PROHIBITED_ACTIONS],
    evidence_manifest: evidenceManifest,
    config_fingerprint_sha256: configFingerprint,
    prev_auth_hash: 'GENESIS',
    created_at_utc: createdAt,
  };

  const recordHash = await computeRecordHash(unsigned);
  return {
    ...unsigned,
    record_hash: recordHash,
  };
}

/**
 * Verifies full authorization chain integrity, active status, UTC expiry window,
 * and live governance configuration fingerprint.
 */
export async function verifyActiveAuthorization(
  chain: SystemAuthorizationRecord[],
  activeConfig: ActiveGovernanceConfig = getLiveActiveGovernanceConfig(),
  nowUtc: Date = new Date()
): Promise<AuthorizationVerificationResult> {
  if (!Array.isArray(chain) || chain.length === 0) {
    return {
      valid: false,
      reason: 'MISSING',
      active_auth_id: null,
      active_auth_hash: null,
      config_match: false,
      chain_intact: false,
      active_record: null,
    };
  }

  // (c) Verify full hash chain integrity from block #0 (GENESIS) through head
  for (let i = 0; i < chain.length; i++) {
    const block = chain[i];
    if (!block || typeof block !== 'object') {
      return {
        valid: false,
        reason: 'TAMPERED',
        active_auth_id: null,
        active_auth_hash: null,
        config_match: false,
        chain_intact: false,
        active_record: null,
      };
    }

    const expectedPrev = i === 0 ? 'GENESIS' : chain[i - 1].record_hash;
    if (block.prev_auth_hash !== expectedPrev) {
      return {
        valid: false,
        reason: 'TAMPERED',
        active_auth_id: block.auth_id || null,
        active_auth_hash: block.record_hash || null,
        config_match: false,
        chain_intact: false,
        active_record: block,
      };
    }

    const expectedHash = await computeRecordHash(block);
    if (block.record_hash !== expectedHash) {
      return {
        valid: false,
        reason: 'TAMPERED',
        active_auth_id: block.auth_id || null,
        active_auth_hash: block.record_hash || null,
        config_match: false,
        chain_intact: false,
        active_record: block,
      };
    }
  }

  const head = chain[chain.length - 1];
  const liveFingerprint = await computeConfigFingerprint(activeConfig);
  const configMatch = head.config_fingerprint_sha256 === liveFingerprint;

  // (a) Check head block lifecycle status
  if (head.status === 'REVOKED') {
    return {
      valid: false,
      reason: 'REVOKED',
      active_auth_id: head.auth_id,
      active_auth_hash: head.record_hash,
      config_match: configMatch,
      chain_intact: true,
      active_record: head,
    };
  }

  if (head.status !== 'ACTIVE') {
    return {
      valid: false,
      reason: 'MISSING',
      active_auth_id: head.auth_id,
      active_auth_hash: head.record_hash,
      config_match: configMatch,
      chain_intact: true,
      active_record: head,
    };
  }

  // (b) Check effective UTC time window
  const nowMs = nowUtc.getTime();
  const fromMs = Date.parse(head.effective_from_utc);
  const expMs = Date.parse(head.expires_at_utc);
  if (!Number.isFinite(fromMs) || !Number.isFinite(expMs) || nowMs < fromMs || nowMs > expMs) {
    return {
      valid: false,
      reason: 'EXPIRED',
      active_auth_id: head.auth_id,
      active_auth_hash: head.record_hash,
      config_match: configMatch,
      chain_intact: true,
      active_record: head,
    };
  }

  // (d) Check live configuration fingerprint match
  if (!configMatch) {
    return {
      valid: false,
      reason: 'CONFIG_DRIFT',
      active_auth_id: head.auth_id,
      active_auth_hash: head.record_hash,
      config_match: false,
      chain_intact: true,
      active_record: head,
    };
  }

  return {
    valid: true,
    active_auth_id: head.auth_id,
    active_auth_hash: head.record_hash,
    config_match: true,
    chain_intact: true,
    active_record: head,
  };
}

/**
 * Ensures cold-start Genesis Demo block exists on fresh initialization, verifies the live chain,
 * and caches the snapshot for synchronous read helpers.
 */
export async function ensureCharterInitialized(
  activeConfig: ActiveGovernanceConfig = getLiveActiveGovernanceConfig()
): Promise<{ chain: SystemAuthorizationRecord[]; verification: AuthorizationVerificationResult }> {
  let chain = readChain();
  if (chain.length === 0) {
    const genesis = await createGenesisDemoAuthorization(activeConfig);
    chain = [genesis];
    writeChain(chain);
    appendAuditEntry({
      event_type: 'AUTHORIZATION_GENESIS_SEEDED',
      actor: `${genesis.approver.full_name} (${genesis.approver.credential_ref})`,
      active_auth_id: genesis.auth_id,
      active_auth_hash: genesis.record_hash,
      details: `Cold-start verifiable Genesis Demo Charter seeded (${ATO_DEMO_SEED_LABEL}).`,
    });
  }

  const verification = await verifyActiveAuthorization(chain, activeConfig);
  emitSnapshot(chain, verification);
  return { chain, verification };
}

/**
 * Issues a new ACTIVE superseding authorization block chained to the previous head.
 * Marks prior ACTIVE block(s) SUPERSEDED and stamps the live config fingerprint.
 */
export async function issueSupersedingAuthorization(
  params: {
    full_name: string;
    role: string;
    credential_ref: string;
    expires_in_days?: number;
    expires_at_utc?: string;
    evidence_note?: string;
    nowUtc?: Date;
    resetBrokenChain?: boolean;
  },
  activeConfig: ActiveGovernanceConfig = getLiveActiveGovernanceConfig()
): Promise<{
  record: SystemAuthorizationRecord;
  chain: SystemAuthorizationRecord[];
  verification: AuthorizationVerificationResult;
}> {
  const fullName = params.full_name.trim();
  const role = params.role.trim();
  const credRef = params.credential_ref.trim();
  if (!fullName || !role || !credRef) {
    throw new Error('Approver full name, role, and credential reference are required.');
  }

  const now = params.nowUtc ?? new Date();
  const nowIso = now.toISOString();
  const existing = readChain();

  // Check if existing chain is intact when deciding whether to link normally or reset recovery anchor
  let baseChain: SystemAuthorizationRecord[];
  if (params.resetBrokenChain) {
    baseChain = [];
  } else {
    baseChain = existing.map((b) =>
      b.status === 'ACTIVE' ? { ...b, status: 'SUPERSEDED' as const } : { ...b }
    );
  }

  const prevHead = baseChain.length > 0 ? baseChain[baseChain.length - 1] : null;
  const prevAuthHash = prevHead ? prevHead.record_hash : 'GENESIS';
  const seqNum = String(baseChain.length + 1).padStart(4, '0');
  const authId = `ATO-SSE-CHARTER-${seqNum}`;

  const effectiveFrom = new Date(now.getTime() - 1_000).toISOString();
  const expiresAt = params.expires_at_utc
    ? new Date(params.expires_at_utc).toISOString()
    : new Date(now.getTime() + (params.expires_in_days ?? 365) * 24 * 60 * 60 * 1000).toISOString();

  const configFingerprint = await computeConfigFingerprint(activeConfig);
  const evidenceManifest = await buildDefaultEvidenceManifest(activeConfig);
  if (params.evidence_note && params.evidence_note.trim()) {
    const note = params.evidence_note.trim();
    evidenceManifest.push({
      artifact: 'authorizer-evidence-note.txt',
      summary: note,
      sha256: await sha256Hex(note),
    });
  }

  const unsigned: Omit<SystemAuthorizationRecord, 'record_hash'> = {
    auth_id: authId,
    platform: ATO_PLATFORM_NAME,
    version: ATO_APP_VERSION,
    status: 'ACTIVE',
    is_demo_seed: false,
    effective_from_utc: effectiveFrom,
    expires_at_utc: expiresAt,
    approver: {
      full_name: fullName,
      role,
      credential_ref: credRef,
      approved_at_utc: nowIso,
    },
    permitted_scope: {
      allowed_regions: [...activeConfig.allowed_regions],
      allowed_actions: [...DEFAULT_ALLOWED_ACTIONS],
      hard_limits: [...DEFAULT_HARD_LIMITS],
    },
    prohibited_actions: [...DEFAULT_PROHIBITED_ACTIONS],
    evidence_manifest: evidenceManifest,
    config_fingerprint_sha256: configFingerprint,
    prev_auth_hash: prevAuthHash,
    created_at_utc: nowIso,
  };

  const record: SystemAuthorizationRecord = {
    ...unsigned,
    record_hash: await computeRecordHash(unsigned),
  };

  const nextChain = [...baseChain, record];
  writeChain(nextChain);

  const verification = await verifyActiveAuthorization(nextChain, activeConfig, now);
  appendAuditEntry({
    event_type: params.resetBrokenChain ? 'AUTHORIZATION_REAUTHORIZED' : 'AUTHORIZATION_SUPERSEDED',
    actor: `${fullName} (${role} • ${credRef})`,
    active_auth_id: record.auth_id,
    active_auth_hash: record.record_hash,
    details: prevHead
      ? `Superseded ${prevHead.auth_id} with ${record.auth_id}. Prev hash: ${prevHead.record_hash.slice(0, 12)}...`
      : `Issued fresh recovery charter ${record.auth_id} anchored at GENESIS.`,
  });
  emitSnapshot(nextChain, verification);

  return { record, chain: nextChain, verification };
}

/**
 * Revokes authorization by appending a chained REVOKED block, immediately triggering
 * fail-closed lock on all gated issuance/sign-off/seal actions.
 */
export async function revokeAuthorization(
  params: {
    actor_name: string;
    actor_role?: string;
    credential_ref?: string;
    reason: string;
    nowUtc?: Date;
  },
  activeConfig: ActiveGovernanceConfig = getLiveActiveGovernanceConfig()
): Promise<{
  record: SystemAuthorizationRecord;
  chain: SystemAuthorizationRecord[];
  verification: AuthorizationVerificationResult;
}> {
  const { chain: existing } = await ensureCharterInitialized(activeConfig);
  const now = params.nowUtc ?? new Date();
  const nowIso = now.toISOString();

  const updatedBase = existing.map((b) =>
    b.status === 'ACTIVE' ? { ...b, status: 'SUPERSEDED' as const } : { ...b }
  );
  const prevHead = updatedBase[updatedBase.length - 1];
  const seqNum = String(updatedBase.length + 1).padStart(4, '0');
  const authId = `ATO-SSE-REVOKED-${seqNum}`;
  const reasonText = params.reason.trim() || 'Manual revocation triggered by authorizing official';
  const actorName = params.actor_name.trim() || 'Group HSE Director';
  const actorRole = params.actor_role?.trim() || 'Authorizing Official';
  const credRef = params.credential_ref?.trim() || 'REV-AUTH-001';

  const configFingerprint = await computeConfigFingerprint(activeConfig);
  const evidenceManifest = await buildDefaultEvidenceManifest(activeConfig);

  const unsigned: Omit<SystemAuthorizationRecord, 'record_hash'> = {
    auth_id: authId,
    platform: ATO_PLATFORM_NAME,
    version: ATO_APP_VERSION,
    status: 'REVOKED',
    is_demo_seed: false,
    effective_from_utc: nowIso,
    expires_at_utc: nowIso,
    approver: {
      full_name: actorName,
      role: actorRole,
      credential_ref: credRef,
      approved_at_utc: nowIso,
    },
    permitted_scope: {
      allowed_regions: [],
      allowed_actions: [],
      hard_limits: [...DEFAULT_HARD_LIMITS],
    },
    prohibited_actions: [...DEFAULT_PROHIBITED_ACTIONS],
    evidence_manifest: evidenceManifest,
    config_fingerprint_sha256: configFingerprint,
    prev_auth_hash: prevHead ? prevHead.record_hash : 'GENESIS',
    created_at_utc: nowIso,
    revocation_reason: reasonText,
  };

  const record: SystemAuthorizationRecord = {
    ...unsigned,
    record_hash: await computeRecordHash(unsigned),
  };

  const nextChain = [...updatedBase, record];
  writeChain(nextChain);

  const verification = await verifyActiveAuthorization(nextChain, activeConfig, now);
  appendAuditEntry({
    event_type: 'AUTHORIZATION_REVOKED',
    reason: 'REVOKED',
    actor: `${actorName} (${actorRole})`,
    active_auth_id: record.auth_id,
    active_auth_hash: record.record_hash,
    details: `Authorization revoked: ${reasonText}. Platform is now FAIL-CLOSED LOCKED.`,
  });
  emitSnapshot(nextChain, verification);

  return { record, chain: nextChain, verification };
}

/**
 * Convenience action to restore operations cleanly from REVOKED, EXPIRED, CONFIG_DRIFT, or TAMPERED states.
 */
export async function reauthorizeCharter(
  params?: {
    full_name?: string;
    role?: string;
    credential_ref?: string;
    expires_in_days?: number;
    evidence_note?: string;
    nowUtc?: Date;
  },
  activeConfig: ActiveGovernanceConfig = getLiveActiveGovernanceConfig()
) {
  const existing = readChain();
  const currentCheck = await verifyActiveAuthorization(existing, activeConfig, params?.nowUtc);
  const resetBroken = !currentCheck.chain_intact;

  return issueSupersedingAuthorization(
    {
      full_name: params?.full_name || 'Group HSE Director',
      role: params?.role || 'Section 16.1 / Group HSE Authorizing Official',
      credential_ref: params?.credential_ref || 'HSE-DIR-REAUTH-001',
      expires_in_days: params?.expires_in_days ?? 365,
      evidence_note:
        params?.evidence_note ||
        `Re-authorized from ${currentCheck.reason || 'ACTIVE'} state with live governance config fingerprint.`,
      nowUtc: params?.nowUtc,
      resetBrokenChain: resetBroken,
    },
    activeConfig
  );
}

/**
 * Fail-closed Zero Trust execution gate for high-stakes issuance, sign-off, sealing, and export actions.
 * Throws AuthorizationGateError (`AUTHORIZATION_REQUIRED_OR_DRIFTED`) and records an
 * `AUTHORIZATION_EXECUTION_BLOCKED` audit entry whenever verification fails.
 */
export async function enforceAuthorizationGate(
  action: GatedComplianceAction,
  opts?: {
    actor?: string;
    activeConfig?: ActiveGovernanceConfig;
    chain?: SystemAuthorizationRecord[];
    nowUtc?: Date;
  }
): Promise<AuthorizationVerificationResult> {
  const activeConfig = opts?.activeConfig ?? getLiveActiveGovernanceConfig();
  const chain = opts?.chain ?? (await ensureCharterInitialized(activeConfig)).chain;
  const verification = await verifyActiveAuthorization(chain, activeConfig, opts?.nowUtc);

  if (!opts?.chain) {
    emitSnapshot(chain, verification);
  }

  if (!verification.valid) {
    const reason = verification.reason ?? 'MISSING';
    appendAuditEntry({
      event_type: 'AUTHORIZATION_EXECUTION_BLOCKED',
      action,
      reason,
      actor: opts?.actor || 'System Operator',
      active_auth_id: verification.active_auth_id,
      active_auth_hash: verification.active_auth_hash,
      details: `Blocked "${action}" due to ${reason} (chain_intact=${verification.chain_intact}, config_match=${verification.config_match}).`,
    });
    if (!opts?.chain) {
      emitSnapshot(chain, verification);
    }
    throw new AuthorizationGateError(reason, action, verification.active_auth_id);
  }

  return verification;
}

/**
 * Builds structured metadata and formatted text for "Section 0: System Authorization & Evidence Anchor".
 */
export function buildSection0AuthorizationAnchor(
  anchorOrVerification: AuthorizationVerificationResult | AtoAnchorSummary | null | undefined
): {
  title: string;
  authId: string;
  parentAuthHash: string;
  shortHash: string;
  configFingerprint: string;
  approver: string;
  validityWindowUtc: string;
  isDemoSeed: boolean;
  markdownLines: string[];
  pdfLines: string[];
} {
  let authId = 'UNVERIFIED';
  let parentAuthHash = 'NONE';
  let configFingerprint = 'N/A';
  let approver = 'N/A';
  let validityWindowUtc = 'N/A';
  let isDemoSeed = false;

  if (anchorOrVerification && 'active_auth_id' in anchorOrVerification) {
    const rec = anchorOrVerification.active_record;
    authId = anchorOrVerification.active_auth_id || 'UNVERIFIED';
    parentAuthHash = anchorOrVerification.active_auth_hash || 'NONE';
    configFingerprint = rec?.config_fingerprint_sha256 || 'N/A';
    approver = rec ? `${rec.approver.full_name} (${rec.approver.role} / ${rec.approver.credential_ref})` : 'N/A';
    validityWindowUtc = rec ? `${rec.effective_from_utc} to ${rec.expires_at_utc}` : 'N/A';
    isDemoSeed = Boolean(rec?.is_demo_seed);
  } else if (anchorOrVerification) {
    authId = anchorOrVerification.authId || 'UNVERIFIED';
    parentAuthHash = anchorOrVerification.parentAuthHash || 'NONE';
    configFingerprint = anchorOrVerification.configFingerprint || 'N/A';
    approver = anchorOrVerification.approverName
      ? `${anchorOrVerification.approverName}${anchorOrVerification.approverRole ? ` (${anchorOrVerification.approverRole})` : ''}`
      : 'N/A';
    validityWindowUtc =
      anchorOrVerification.effectiveFromUtc && anchorOrVerification.expiresAtUtc
        ? `${anchorOrVerification.effectiveFromUtc} to ${anchorOrVerification.expiresAtUtc}`
        : 'N/A';
    isDemoSeed = Boolean(anchorOrVerification.isDemoSeed);
  }

  const shortHash = parentAuthHash.length > 16 ? `${parentAuthHash.slice(0, 16)}...` : parentAuthHash;

  return {
    title: 'Section 0: System Authorization & Evidence Anchor',
    authId,
    parentAuthHash,
    shortHash,
    configFingerprint,
    approver,
    validityWindowUtc,
    isDemoSeed,
    markdownLines: [
      '## Section 0: System Authorization & Evidence Anchor',
      `- **Active Charter ID**: \`${authId}\`${isDemoSeed ? ' (`DEMO_SEED_AUTHORIZATION`)' : ''}`,
      `- **Parent Auth Hash (short)**: \`${shortHash}\``,
      `- **Parent Auth Hash (full SHA-256)**: \`${parentAuthHash}\``,
      `- **Config Fingerprint (SHA-256)**: \`${configFingerprint}\``,
      `- **Authorizing Official**: ${approver}`,
      `- **Validity Window (UTC)**: ${validityWindowUtc}`,
    ],
    pdfLines: [
      `SECTION 0: SYSTEM AUTHORIZATION & EVIDENCE ANCHOR`,
      `Charter ID: ${authId}${isDemoSeed ? ' [DEMO SEED]' : ''} | Parent Auth: ${shortHash}`,
      `Full parent_auth_hash: ${parentAuthHash}`,
      `Config SHA-256: ${configFingerprint.slice(0, 32)}${configFingerprint.length > 32 ? '...' : ''}`,
    ],
  };
}

