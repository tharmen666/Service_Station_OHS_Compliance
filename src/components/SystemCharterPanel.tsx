import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Lock,
  Copy,
  Check,
  RefreshCw,
  FileKey2,
  Ban,
  AlertOctagon,
  Clock,
  UserCheck,
  Link2,
} from 'lucide-react';
import {
  CharterSnapshot,
  DEFAULT_PROHIBITED_ACTIONS,
  ensureCharterInitialized,
  getCachedAuthorizationSnapshot,
  issueSupersedingAuthorization,
  reauthorizeCharter,
  revokeAuthorization,
  subscribeCharterChange,
} from '../lib/gear-ato-charter';

interface SystemCharterPanelProps {
  compact?: boolean;
}

function truncateHash(hash: string | null | undefined, start = 14, end = 8): string {
  if (!hash) return 'NONE';
  if (hash.length <= start + end + 3) return hash;
  return `${hash.slice(0, start)}...${hash.slice(-end)}`;
}

export const SystemCharterPanel: React.FC<SystemCharterPanelProps> = () => {
  const [snapshot, setSnapshot] = useState<CharterSnapshot | null>(() =>
    getCachedAuthorizationSnapshot()
  );
  const [loading, setLoading] = useState<boolean>(!snapshot);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<boolean>(false);

  // Issue Superseding Charter form state
  const [approverName, setApproverName] = useState<string>('');
  const [approverRole, setApproverRole] = useState<string>('Group HSE / Ops Director');
  const [credentialRef, setCredentialRef] = useState<string>('');
  const [expiryDays, setExpiryDays] = useState<number>(365);
  const [evidenceNote, setEvidenceNote] = useState<string>('');

  // Revocation input state
  const [revokeReason, setRevokeReason] = useState<string>(
    'Emergency governance hold — verify live configuration before resuming issuance.'
  );

  useEffect(() => {
    let active = true;
    const unsub = subscribeCharterChange((next) => {
      if (active) setSnapshot(next);
    });
    void ensureCharterInitialized()
      .then(() => {
        if (active) {
          setSnapshot(getCachedAuthorizationSnapshot());
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const handleCopy = async (key: string, value: string) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(value);
      } else {
        const ta = document.createElement('textarea');
        ta.value = value;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleIssueSuperseding = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionMsg(null);
    if (!approverName.trim() || !approverRole.trim() || !credentialRef.trim()) {
      setActionMsg({
        ok: false,
        text: 'Approver Name, Role, and Credential Ref are required to issue a superseding charter.',
      });
      return;
    }
    setBusy(true);
    try {
      const res = await issueSupersedingAuthorization({
        full_name: approverName,
        role: approverRole,
        credential_ref: credentialRef,
        expires_in_days: Math.max(1, Number(expiryDays) || 365),
        evidence_note: evidenceNote,
        resetBrokenChain: snapshot ? !snapshot.verification.chain_intact : false,
      });
      setApproverName('');
      setCredentialRef('');
      setEvidenceNote('');
      setActionMsg({
        ok: true,
        text: `Issued ${res.record.auth_id} signed by ${res.record.approver.full_name}. Chain intact & active.`,
      });
    } catch (err: any) {
      setActionMsg({ ok: false, text: err?.message || 'Failed to issue superseding charter.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async () => {
    setActionMsg(null);
    setBusy(true);
    try {
      const res = await revokeAuthorization({
        actor_name: approverName.trim() || 'Group HSE Director',
        actor_role: approverRole.trim() || 'Authorizing Official',
        reason: revokeReason,
      });
      setActionMsg({
        ok: false,
        text: `Authorization REVOKED (${res.record.auth_id}). High-stakes issuance, sign-offs, sealing & exports are now FAIL-CLOSED LOCKED.`,
      });
    } catch (err: any) {
      setActionMsg({ ok: false, text: err?.message || 'Failed to revoke authorization.' });
    } finally {
      setBusy(false);
    }
  };

  const handleReauthorizeNow = async () => {
    setActionMsg(null);
    setBusy(true);
    try {
      const res = await reauthorizeCharter({
        full_name: approverName.trim() || 'Group HSE Director',
        role: approverRole.trim() || 'Section 16.1 / Group HSE Authorizing Official',
        credential_ref: credentialRef.trim() || 'HSE-DIR-REAUTH-001',
        expires_in_days: Math.max(1, Number(expiryDays) || 365),
        evidence_note:
          evidenceNote.trim() || 'Operations restored via System Charter (ATO) re-authorization.',
      });
      setActionMsg({
        ok: true,
        text: `Charter restored to ACTIVE (${res.record.auth_id}). All gated workflows unlocked.`,
      });
    } catch (err: any) {
      setActionMsg({ ok: false, text: err?.message || 'Failed to re-authorize charter.' });
    } finally {
      setBusy(false);
    }
  };

  if (loading || !snapshot) {
    return (
      <div className="p-6 rounded-3xl bg-slate-900 border border-slate-800 text-xs text-slate-300 flex items-center gap-2">
        <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
        <span>Verifying Zero Trust System Authorization (ATO) hash chain...</span>
      </div>
    );
  }

  const { verification, chain, auditLog } = snapshot;
  const activeRecord = verification.active_record || (chain.length > 0 ? chain[chain.length - 1] : null);
  const isLocked = !verification.valid;
  const blockedEvents = auditLog.filter((e) => e.event_type === 'AUTHORIZATION_EXECUTION_BLOCKED');

  return (
    <div
      data-testid="system-charter-panel"
      className="space-y-5 text-slate-100 max-w-full overflow-x-hidden"
    >
      {/* Top Status Header Card */}
      <div
        className={`p-5 rounded-3xl border-2 shadow-xl space-y-4 ${
          isLocked
            ? 'bg-gradient-to-r from-rose-950/60 via-slate-900 to-slate-950 border-rose-500/70'
            : 'bg-gradient-to-r from-emerald-950/50 via-slate-900 to-slate-950 border-emerald-500/50'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                data-testid="ato-status-badge"
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black tracking-wide border ${
                  isLocked
                    ? 'bg-rose-500/20 text-rose-300 border-rose-400/60'
                    : 'bg-emerald-500/20 text-emerald-300 border-emerald-400/60'
                }`}
              >
                {isLocked ? (
                  <>
                    <ShieldAlert className="w-4 h-4 flex-shrink-0" />
                    <span>FAIL-CLOSED LOCKED • {verification.reason || 'MISSING'}</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4 flex-shrink-0" />
                    <span>CHAIN INTACT • CONFIG MATCH</span>
                  </>
                )}
              </span>

              {activeRecord?.is_demo_seed && (
                <span
                  data-testid="ato-demo-seed-badge"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/50 text-[11px] font-black uppercase"
                >
                  <FileKey2 className="w-3.5 h-3.5" />
                  <span>DEMO SEED</span>
                </span>
              )}
            </div>

            <h3 className="text-lg sm:text-xl font-black text-white leading-tight">
              System Charter (ATO) — G.E.A.R. Moment-of-Decision Anchor
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Immutable SHA-256 hash-chained authorization governing certificate issuance, NCR sign-offs, shift sealing, and compliance exports. Read-only views and Nelly advisory guidance stay accessible during fail-closed locks.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={handleReauthorizeNow}
              disabled={busy}
              data-testid="ato-reauthorize-btn"
              className={`min-h-[44px] px-4 py-2.5 rounded-xl font-black text-xs flex items-center justify-center gap-2 transition ${
                isLocked
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg'
                  : 'bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/40'
              }`}
            >
              <RefreshCw className="w-4 h-4" />
              <span>Re-Authorize Now</span>
            </button>
          </div>
        </div>

        {actionMsg && (
          <div
            role="status"
            data-testid="ato-action-feedback"
            className={`p-3 rounded-xl border text-xs font-bold ${
              actionMsg.ok
                ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
                : 'bg-rose-950/70 border-rose-500/60 text-rose-200'
            }`}
          >
            {actionMsg.text}
          </div>
        )}
      </div>

      {/* Active Approver & Cryptographic Anchors */}
      {activeRecord && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3 min-w-0">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-300">
              <UserCheck className="w-4 h-4" />
              <span>Active Approver Summary</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 min-w-0">
                <span className="text-slate-400 block text-[11px]">Authorizing Official</span>
                <strong className="text-white block break-words" data-testid="ato-approver-name">
                  {activeRecord.approver.full_name}
                </strong>
                <span className="text-slate-300 block">{activeRecord.approver.role}</span>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 min-w-0">
                <span className="text-slate-400 block text-[11px]">Charter &amp; Credential Ref</span>
                <strong className="text-amber-300 font-mono block break-all">
                  {activeRecord.auth_id}
                </strong>
                <span className="text-slate-300 font-mono block break-all">
                  {activeRecord.approver.credential_ref}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 min-w-0">
                <span className="text-slate-400 flex items-center gap-1 text-[11px]">
                  <Clock className="w-3 h-3" /> Effective From (UTC)
                </span>
                <span className="text-emerald-300 font-mono text-[11px] break-all">
                  {activeRecord.effective_from_utc}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 min-w-0">
                <span className="text-slate-400 flex items-center gap-1 text-[11px]">
                  <Clock className="w-3 h-3" /> Expires At (UTC)
                </span>
                <span className="text-amber-200 font-mono text-[11px] break-all">
                  {activeRecord.expires_at_utc}
                </span>
              </div>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3 min-w-0">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-cyan-300">
              <Link2 className="w-4 h-4" />
              <span>Cryptographic Chain &amp; Config Fingerprint</span>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-start justify-between gap-2 min-w-0">
                <div className="min-w-0">
                  <span className="text-slate-400 block text-[11px]">Active record_hash (parent_auth_hash)</span>
                  <code className="text-emerald-300 font-mono text-[11px] break-all block">
                    {activeRecord.record_hash}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('record_hash', activeRecord.record_hash)}
                  aria-label="Copy record hash"
                  className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex-shrink-0 min-h-[36px] min-w-[36px] flex items-center justify-center"
                >
                  {copiedKey === 'record_hash' ? (
                    <Check className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-start justify-between gap-2 min-w-0">
                <div className="min-w-0">
                  <span className="text-slate-400 block text-[11px]">config_fingerprint_sha256</span>
                  <code className="text-cyan-300 font-mono text-[11px] break-all block">
                    {activeRecord.config_fingerprint_sha256}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('config_fp', activeRecord.config_fingerprint_sha256)}
                  aria-label="Copy config fingerprint"
                  className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex-shrink-0 min-h-[36px] min-w-[36px] flex items-center justify-center"
                >
                  {copiedKey === 'config_fp' ? (
                    <Check className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>

              <div className="flex flex-wrap gap-2 text-[11px] font-mono">
                <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-300">
                  Chain Blocks: <strong className="text-white">{chain.length}</strong>
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-300">
                  prev_auth_hash:{' '}
                  <strong className="text-amber-300">{truncateHash(activeRecord.prev_auth_hash, 10, 6)}</strong>
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-slate-300">
                  Version: <strong className="text-white">{activeRecord.version}</strong>
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Permitted Scope & Hard Prohibitions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3 min-w-0">
          <h4 className="text-xs font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            <span>Permitted Scope &amp; Hard Limits</span>
          </h4>
          {activeRecord && (
            <div className="space-y-3 text-xs">
              <div>
                <span className="text-slate-400 block mb-1 text-[11px]">Allowed Regions:</span>
                <div className="flex flex-wrap gap-1.5">
                  {(activeRecord.permitted_scope.allowed_regions.length > 0
                    ? activeRecord.permitted_scope.allowed_regions
                    : ['NONE (REVOKED)']
                  ).map((r) => (
                    <span
                      key={r}
                      className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono font-bold text-[11px]"
                    >
                      {r}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-slate-400 block mb-1 text-[11px]">Hard Operational Limits:</span>
                <ul className="space-y-1 text-slate-300 list-disc list-inside text-[11px]">
                  {activeRecord.permitted_scope.hard_limits.map((lim) => (
                    <li key={lim}>{lim}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>

        <div className="p-5 rounded-2xl bg-slate-900 border border-rose-500/30 space-y-3 min-w-0">
          <h4 className="text-xs font-black uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
            <Ban className="w-4 h-4" />
            <span>Hard Prohibitions (Non-Negotiable)</span>
          </h4>
          <div className="flex flex-wrap gap-2" data-testid="ato-prohibited-actions">
            {(activeRecord?.prohibited_actions ?? [...DEFAULT_PROHIBITED_ACTIONS]).map((act) => (
              <span
                key={act}
                className="px-2.5 py-1.5 rounded-xl bg-rose-950/60 text-rose-200 border border-rose-500/50 font-mono text-[11px] font-bold break-all"
              >
                {act}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Evidence Manifest */}
      {activeRecord && (
        <div
          data-testid="ato-evidence-manifest"
          className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3"
        >
          <h4 className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <Lock className="w-4 h-4" />
            <span>Evidence Manifest ({activeRecord.evidence_manifest.length} Artifacts)</span>
          </h4>
          <div className="space-y-2">
            {activeRecord.evidence_manifest.map((item, idx) => (
              <div
                key={`${item.artifact}-${idx}`}
                className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-mono font-bold text-white break-all">{item.artifact}</div>
                  <p className="text-slate-400 text-[11px]">{item.summary}</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <code className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-cyan-300 font-mono text-[11px]">
                    {truncateHash(item.sha256, 12, 6)}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopy(`ev-${idx}`, item.sha256)}
                    aria-label={`Copy SHA-256 for ${item.artifact}`}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 min-h-[34px] min-w-[34px] flex items-center justify-center"
                  >
                    {copiedKey === `ev-${idx}` ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Action Controls: Issue Superseding Charter & Revoke */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <form
          onSubmit={handleIssueSuperseding}
          data-testid="ato-supersede-form"
          className="lg:col-span-7 p-5 rounded-2xl bg-slate-900 border border-emerald-500/30 space-y-3"
        >
          <h4 className="text-xs font-black uppercase tracking-wider text-emerald-300">
            Issue Superseding Charter (Group HSE / Ops Director Sign-Off)
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <input
              type="text"
              data-testid="ato-input-name"
              placeholder="Approver Full Name"
              value={approverName}
              onChange={(e) => setApproverName(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white min-h-[44px]"
            />
            <input
              type="text"
              data-testid="ato-input-role"
              placeholder="Approver Role"
              value={approverRole}
              onChange={(e) => setApproverRole(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white min-h-[44px]"
            />
            <input
              type="text"
              data-testid="ato-input-credential"
              placeholder="Credential / Appointment Ref"
              value={credentialRef}
              onChange={(e) => setCredentialRef(e.target.value)}
              className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono min-h-[44px]"
            />
            <input
              type="number"
              min={1}
              max={1095}
              data-testid="ato-input-expiry"
              placeholder="Expiry (days)"
              value={expiryDays}
              onChange={(e) => setExpiryDays(Number(e.target.value))}
              className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-mono min-h-[44px]"
            />
          </div>
          <input
            type="text"
            data-testid="ato-input-note"
            placeholder="Evidence Note (optional — hashed into manifest)"
            value={evidenceNote}
            onChange={(e) => setEvidenceNote(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs min-h-[44px]"
          />
          <button
            type="submit"
            disabled={busy}
            data-testid="ato-issue-superseding-btn"
            className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs transition shadow"
          >
            Issue Superseding Charter
          </button>
        </form>

        <div className="lg:col-span-5 p-5 rounded-2xl bg-slate-900 border border-rose-500/40 space-y-3 flex flex-col justify-between">
          <div className="space-y-2.5">
            <h4 className="text-xs font-black uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
              <AlertOctagon className="w-4 h-4" />
              <span>Revoke Authorization (Live Fail-Closed Test)</span>
            </h4>
            <p className="text-[11px] text-slate-300">
              Immediately appends a chained <code className="text-rose-300">REVOKED</code> block to lock certificate issuance, NCR closures, shift sealing, and exports until re-authorized.
            </p>
            <textarea
              rows={2}
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white text-xs"
            />
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleRevoke}
            data-testid="ato-revoke-btn"
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs transition shadow"
          >
            Revoke Authorization
          </button>
        </div>
      </div>

      {/* Chained Ledger History & Blocked Execution Audit Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
          <div className="font-black uppercase text-amber-300 tracking-wider">
            Authorization Hash Chain ({chain.length} blocks)
          </div>
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {[...chain].reverse().map((blk) => (
              <div
                key={blk.auth_id}
                className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 font-mono text-[11px] space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="font-bold text-white">{blk.auth_id}</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-black ${
                      blk.status === 'ACTIVE'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : blk.status === 'REVOKED'
                          ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {blk.status}
                  </span>
                </div>
                <div className="text-slate-400 break-all">
                  prev: {truncateHash(blk.prev_auth_hash, 10, 6)} → hash: {truncateHash(blk.record_hash, 10, 6)}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div
          data-testid="ato-blocked-audit-log"
          className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2 text-xs"
        >
          <div className="font-black uppercase text-rose-300 tracking-wider">
            Blocked Execution &amp; Charter Events ({blockedEvents.length} blocked / {auditLog.length} total)
          </div>
          <div className="space-y-2 max-h-48 overflow-y-auto font-mono text-[11px]">
            {auditLog.slice(0, 12).map((ev) => (
              <div key={ev.id} className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 space-y-0.5">
                <div className="flex flex-wrap justify-between gap-1">
                  <strong
                    className={
                      ev.event_type === 'AUTHORIZATION_EXECUTION_BLOCKED' ||
                      ev.event_type === 'AUTHORIZATION_REVOKED'
                        ? 'text-rose-300'
                        : 'text-emerald-300'
                    }
                  >
                    {ev.event_type}
                  </strong>
                  <span className="text-slate-400">{ev.timestamp_utc.slice(11, 19)}Z</span>
                </div>
                <div className="text-slate-300 break-words">{ev.details}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

