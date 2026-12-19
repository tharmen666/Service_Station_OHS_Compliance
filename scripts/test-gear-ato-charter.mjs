import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

// Minimal in-memory localStorage mock for Node unit tests of browser-persisted stores
const memoryStorage = new Map();
globalThis.localStorage = {
  getItem: (k) => (memoryStorage.has(k) ? memoryStorage.get(k) : null),
  setItem: (k, v) => memoryStorage.set(k, String(v)),
  removeItem: (k) => memoryStorage.delete(k),
  clear: () => memoryStorage.clear(),
};

const tmpBundle = '.tmp-test-gear-ato.mjs';

try {
  await build({
    stdin: {
      contents: `
        export * from './src/lib/gear-ato-charter.ts';
        export * from './src/lib/certificateStore.ts';
        export * from './src/lib/wetstockAuditLedger.ts';
        export * from './src/lib/ncrStore.ts';
        export * from './src/lib/safetyFileEngine.ts';
        export * from './src/lib/pdfGenerator.ts';
      `,
      resolveDir: process.cwd(),
      loader: 'ts',
    },
    outfile: tmpBundle,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
  });

  const mod = await import(`${pathToFileURL(path.resolve(tmpBundle)).href}?t=${Date.now()}`);

  // 1. Canonical JSON & SHA-256 determinism regardless of key insertion order
  const cfgA = mod.getLiveActiveGovernanceConfig();
  const cfgB = Object.fromEntries(Object.entries(cfgA).reverse());
  const fpA = await mod.computeConfigFingerprint(cfgA);
  const fpB = await mod.computeConfigFingerprint(cfgB);
  assert.match(fpA, /^[a-f0-9]{64}$/, 'config fingerprint must be 64-char hex SHA-256');
  assert.equal(fpA, fpB, 'canonical fingerprint must be identical regardless of key order');

  // 2. Genesis block creation on cold start
  mod.clearCharterStateForTests();
  const init = await mod.ensureCharterInitialized(cfgA);
  assert.equal(init.chain.length, 1);
  const genesis = init.chain[0];
  assert.equal(genesis.auth_id, 'ATO-SSE-GENESIS-0001');
  assert.equal(genesis.platform, 'Service Station Enterprise');
  assert.equal(genesis.version, '1.1.0');
  assert.equal(genesis.status, 'ACTIVE');
  assert.equal(genesis.is_demo_seed, true);
  assert.equal(genesis.seed_label, 'DEMO_SEED_AUTHORIZATION');
  assert.equal(genesis.prev_auth_hash, 'GENESIS');
  assert.equal(genesis.config_fingerprint_sha256, fpA);
  assert.equal(genesis.record_hash, await mod.computeRecordHash(genesis));
  for (const requiredProhibition of [
    'AUTONOMOUS_INCIDENT_SIGNOFF',
    'BYPASS_CERTIFICATE_QUIZ_GATE',
    'OVERWRITE_SEALED_SHIFT_IN_PLACE',
    'UNCITED_STATUTORY_ADVICE',
    'UNAPPROVED_EXTERNAL_PII_EGRESS',
  ]) {
    assert.ok(
      genesis.prohibited_actions.includes(requiredProhibition),
      `Genesis block must prohibit ${requiredProhibition}`
    );
  }
  assert.equal(init.verification.valid, true);
  assert.equal(init.verification.chain_intact, true);
  assert.equal(init.verification.config_match, true);
  assert.equal(init.verification.active_auth_id, 'ATO-SSE-GENESIS-0001');

  // 3. Issue superseding block & verify prev_auth_hash chaining
  const supersededRes = await mod.issueSupersedingAuthorization(
    {
      full_name: 'N. Patel',
      role: 'Group HSE Director',
      credential_ref: 'HSE-DIR-2026-09',
      expires_in_days: 365,
      evidence_note: 'Annual board safety charter approval.',
    },
    cfgA
  );
  assert.equal(supersededRes.chain.length, 2);
  assert.equal(supersededRes.chain[0].status, 'SUPERSEDED');
  assert.equal(supersededRes.chain[1].status, 'ACTIVE');
  assert.equal(supersededRes.chain[1].is_demo_seed, false);
  assert.equal(supersededRes.chain[1].prev_auth_hash, supersededRes.chain[0].record_hash);
  assert.equal(supersededRes.verification.valid, true);
  assert.equal(supersededRes.verification.chain_intact, true);
  assert.equal(supersededRes.verification.config_match, true);

  // 4a. Fail-closed: MISSING
  const missingCheck = await mod.verifyActiveAuthorization([], cfgA);
  assert.equal(missingCheck.valid, false);
  assert.equal(missingCheck.reason, 'MISSING');
  await assert.rejects(
    () => mod.enforceAuthorizationGate('CERTIFICATE_ISSUANCE', { chain: [], activeConfig: cfgA }),
    /AUTHORIZATION_REQUIRED_OR_DRIFTED \(MISSING\)/
  );

  // 4b. Fail-closed: EXPIRED
  const pastCheck = await mod.verifyActiveAuthorization(
    supersededRes.chain,
    cfgA,
    new Date(Date.now() + 500 * 24 * 60 * 60 * 1000)
  );
  assert.equal(pastCheck.valid, false);
  assert.equal(pastCheck.reason, 'EXPIRED');
  await assert.rejects(
    () =>
      mod.enforceAuthorizationGate('SHIFT_HANDOVER_SEAL', {
        chain: supersededRes.chain,
        activeConfig: cfgA,
        nowUtc: new Date(Date.now() + 500 * 24 * 60 * 60 * 1000),
      }),
    /AUTHORIZATION_REQUIRED_OR_DRIFTED \(EXPIRED\)/
  );

  // 4c. Fail-closed: CONFIG_DRIFT
  const driftedCfg = { ...cfgA, certificate_pass_threshold_pct: 60 };
  const driftCheck = await mod.verifyActiveAuthorization(supersededRes.chain, driftedCfg);
  assert.equal(driftCheck.valid, false);
  assert.equal(driftCheck.reason, 'CONFIG_DRIFT');
  assert.equal(driftCheck.config_match, false);
  assert.equal(driftCheck.chain_intact, true);
  await assert.rejects(
    () =>
      mod.enforceAuthorizationGate('AUDIT_PACK_EXPORT', {
        chain: supersededRes.chain,
        activeConfig: driftedCfg,
      }),
    /AUTHORIZATION_REQUIRED_OR_DRIFTED \(CONFIG_DRIFT\)/
  );

  // 4d. Fail-closed: TAMPERED (head block AND historical genesis block)
  const tamperedHead = supersededRes.chain.map((b, i) =>
    i === 1 ? { ...b, approver: { ...b.approver, full_name: 'Mallory' } } : { ...b }
  );
  const tamperedHeadCheck = await mod.verifyActiveAuthorization(tamperedHead, cfgA);
  assert.equal(tamperedHeadCheck.valid, false);
  assert.equal(tamperedHeadCheck.reason, 'TAMPERED');
  assert.equal(tamperedHeadCheck.chain_intact, false);

  const tamperedGenesis = supersededRes.chain.map((b, i) =>
    i === 0 ? { ...b, version: '0.0.1' } : { ...b }
  );
  const tamperedGenesisCheck = await mod.verifyActiveAuthorization(tamperedGenesis, cfgA);
  assert.equal(tamperedGenesisCheck.valid, false);
  assert.equal(tamperedGenesisCheck.reason, 'TAMPERED');
  assert.equal(tamperedGenesisCheck.chain_intact, false);

  // 4e. Fail-closed: REVOKED
  const revRes = await mod.revokeAuthorization(
    {
      actor_name: 'N. Patel',
      reason: 'Scheduled governance review hold',
    },
    cfgA
  );
  assert.equal(revRes.verification.valid, false);
  assert.equal(revRes.verification.reason, 'REVOKED');
  assert.equal(revRes.verification.chain_intact, true);
  await assert.rejects(
    () => mod.enforceAuthorizationGate('NCR_COMPLIANCE_SIGNOFF', { actor: 'Site Mgr' }),
    /AUTHORIZATION_REQUIRED_OR_DRIFTED \(REVOKED\)/
  );

  // Verify certificateStore also refuses silent issuance while cached snapshot is REVOKED
  assert.throws(
    () =>
      mod.issueAndStoreCertificate({
        candidateName: 'Blocked Candidate',
        moduleName: 'Basic Forecourt Safety',
        score: 38,
        totalQuestions: 42,
        siteName: 'STN-ALPHA',
      }),
    /AUTHORIZATION_REQUIRED_OR_DRIFTED \(REVOKED\)/
  );

  // Verify AUTHORIZATION_EXECUTION_BLOCKED audit log entry recorded
  const auditLog = mod.getAuthorizationAuditLog();
  assert.ok(
    auditLog.some(
      (e) =>
        e.event_type === 'AUTHORIZATION_EXECUTION_BLOCKED' &&
        e.reason === 'REVOKED' &&
        e.action === 'NCR_COMPLIANCE_SIGNOFF'
    ),
    'Blocked execution must be recorded in authorization audit log'
  );

  // 5. Re-authorize and verify parent_auth_hash propagation onto issued certificates, sealed handovers, NCRs, Safety File & PDF
  const reauth = await mod.reauthorizeCharter(
    {
      full_name: 'D. Tharmen',
      role: 'Operations Director',
      credential_ref: 'OPS-DIR-2026-01',
    },
    cfgA
  );
  assert.equal(reauth.verification.valid, true);
  const activeHash = reauth.verification.active_auth_hash;
  assert.match(activeHash, /^[a-f0-9]{64}$/);

  // 5a. Certificate issuance + supervisor verification
  const cert = mod.issueAndStoreCertificate({
    candidateName: 'Attendant A',
    moduleName: 'Basic Forecourt Safety & OHS Awareness Training',
    score: 38,
    totalQuestions: 42,
    siteName: 'STN-ALPHA',
  });
  assert.ok(cert, 'valid pass certificate must issue when charter is ACTIVE');
  assert.equal(cert.parent_auth_hash, activeHash);
  assert.equal(cert.parent_auth_id, reauth.record.auth_id);
  const verifiedCert = mod.markCertificateVerified(cert.certificateId, 'Sec 16.2 Lead', '16.2-01');
  assert.equal(verifiedCert.parent_auth_hash, activeHash);

  // 5b. Shift handover seal & variance resolution
  mod.clearWetstockAuditLedger();
  const hnd = mod.closeShiftHandover({
    siteCode: 'STN-ALPHA',
    shiftId: 'SHF-ATO-1',
    handoverClosedBy: 'Cashier 1',
    varianceLitres: -120,
    varianceValueLocal: -2700,
    hasOpenDiscrepancy: true,
    parent_auth_hash: activeHash,
    parent_auth_id: reauth.record.auth_id,
  });
  assert.equal(hnd.record.eventType, 'VARIANCE_OPEN_INVESTIGATION');
  assert.equal(hnd.record.parent_auth_hash, activeHash);
  assert.equal(hnd.auditEvent.parent_auth_hash, activeHash);

  const resolved = mod.resolveVarianceInvestigation(hnd.record.id, {
    supervisorName: 'Sec 16.2 Lead',
    rootCause: 'Meter calibration offset verified',
    correctiveAction: 'Recalibrated nozzle',
    parent_auth_hash: activeHash,
    parent_auth_id: reauth.record.auth_id,
  });
  assert.equal(resolved.record.eventType, 'VARIANCE_RESOLVED');
  assert.equal(resolved.record.parent_auth_hash, activeHash);
  assert.equal(resolved.auditEvent.parent_auth_hash, activeHash);

  // 5c. NCR closure
  const ncrsAfter = mod.updateNcrStatus('NCR-WET-TK04-INIT', 'CLOSED', {
    resolvedBy: 'D. Tharmen',
    closureNotes: 'NDT passed',
    parent_auth_hash: activeHash,
    parent_auth_id: reauth.record.auth_id,
  });
  const closedNcr = ncrsAfter.find((n) => n.id === 'NCR-WET-TK04-INIT');
  assert.equal(closedNcr.parent_auth_hash, activeHash);
  assert.equal(closedNcr.parent_auth_id, reauth.record.auth_id);

  // 5d. Safety File Section 0
  const sf = mod.SafetyFileEngine.generateMasterSafetyFile(
    {
      siteName: 'STN-ALPHA',
      physicalAddress: '1 Main Rd',
      managerName: 'Sec 16.2 Manager',
      safetyRepresentative: 'SHE Rep',
      effectiveDate: '2026-12-19',
    },
    {
      authId: reauth.record.auth_id,
      parentAuthHash: activeHash,
      configFingerprint: reauth.record.config_fingerprint_sha256,
      approverName: reauth.record.approver.full_name,
    }
  );
  assert.equal(sf.sections[0].sectionNumber, 0);
  assert.match(sf.sections[0].title, /System Authorization & Evidence Anchor/);
  assert.equal(sf.header.parent_auth_hash, activeHash);

  // 5e. PDF bytes Section 0
  const pdfBytes = mod.buildValidPdfBytes('ATO Test Doc', 'Statutory body content.');
  const pdfText = new TextDecoder().decode(pdfBytes);
  assert.match(pdfText, /SECTION 0: SYSTEM AUTHORIZATION & EVIDENCE ANCHOR/);
  assert.ok(pdfText.includes(activeHash), 'PDF must embed full parent_auth_hash');

  console.log('ALL GEAR ATO CHARTER ZERO-TRUST UNIT TESTS PASSED!');
} finally {
  if (fs.existsSync(tmpBundle)) {
    fs.unlinkSync(tmpBundle);
  }
}

