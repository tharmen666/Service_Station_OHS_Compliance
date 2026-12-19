import { test, expect } from '@playwright/test';

test.describe('Zero Trust System Authorization / Genesis ATO Charter', () => {
  test('Genesis ATO verification, live revocation fail-closed lock, blocked actions, superseding re-authorization & 360px mobile layout', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('fonts.gstatic.com')) {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    // 1. Navigate to Pillar 4 -> System Charter (ATO)
    await page.getByTestId('pillar-nav-executiveAudit').click();
    await page.getByTestId('exec-subtab-systemCharter').click();
    await expect(page.getByTestId('system-charter-panel')).toBeVisible();
    await expect(page.getByTestId('ato-status-badge')).toContainText('CHAIN INTACT • CONFIG MATCH');
    await expect(page.getByTestId('ato-demo-seed-badge')).toContainText('DEMO SEED');

    // Verify all 5 required prohibitions & evidence manifest render
    const prohibitions = page.getByTestId('ato-prohibited-actions');
    for (const act of [
      'AUTONOMOUS_INCIDENT_SIGNOFF',
      'BYPASS_CERTIFICATE_QUIZ_GATE',
      'OVERWRITE_SEALED_SHIFT_IN_PLACE',
      'UNCITED_STATUTORY_ADVICE',
      'UNAPPROVED_EXTERNAL_PII_EGRESS',
    ]) {
      await expect(prohibitions).toContainText(act);
    }
    await expect(page.getByTestId('ato-evidence-manifest')).toContainText(
      'statutory-citation-and-training-gate.json'
    );

    // 2. Revoke authorization -> fail-closed locked
    await page.getByTestId('ato-revoke-btn').click();
    await expect(page.getByTestId('ato-status-badge')).toContainText('FAIL-CLOSED LOCKED • REVOKED');

    // 3. Verify read-only Nelly advisory remains accessible while gated actions are blocked
    await page.getByTestId('open-nelly-btn').click();
    await expect(page.getByTestId('nelly-ato-advisory-pill')).toContainText('Advisory-Only');
    await page.getByRole('button', { name: 'Close Nelly Window' }).click();

    // 3a. Attempt gated NCR closure -> blocked with AUTHORIZATION_REQUIRED_OR_DRIFTED
    await page.getByTestId('exec-subtab-ncrTracker').click();
    await page.getByRole('button', { name: /Close NCR \(SHA-256\)/i }).first().click();
    await expect(page.getByTestId('ncr-ato-blocked-banner')).toContainText(
      'AUTHORIZATION_REQUIRED_OR_DRIFTED'
    );
    await expect(page.getByTestId('ncr-ato-blocked-banner')).toContainText('REVOKED');

    // 3b. Attempt gated shift handover closure -> blocked with AUTHORIZATION_REQUIRED_OR_DRIFTED
    await page.getByTestId('pillar-nav-shiftWetstock').click();
    await page.getByTestId('shift-step-3').click();
    await page.getByTestId('close-shift-handover-btn').click();
    await expect(page.getByTestId('step3-handover-status')).toContainText(
      'AUTHORIZATION_REQUIRED_OR_DRIFTED'
    );

    // 4. Return to System Charter (ATO), verify AUTHORIZATION_EXECUTION_BLOCKED audit log, then issue superseding charter
    await page.getByTestId('pillar-nav-executiveAudit').click();
    await page.getByTestId('exec-subtab-systemCharter').click();
    await expect(page.getByTestId('ato-blocked-audit-log')).toContainText(
      'AUTHORIZATION_EXECUTION_BLOCKED'
    );

    await page.getByTestId('ato-input-name').fill('N. Patel');
    await page.getByTestId('ato-input-role').fill('Group HSE Director');
    await page.getByTestId('ato-input-credential').fill('HSE-DIR-2026-88');
    await page.getByTestId('ato-input-note').fill('Live board authorization override.');
    await page.getByTestId('ato-issue-superseding-btn').click();

    await expect(page.getByTestId('ato-status-badge')).toContainText('CHAIN INTACT • CONFIG MATCH');
    await expect(page.getByTestId('ato-demo-seed-badge')).toHaveCount(0);
    await expect(page.getByTestId('ato-approver-name')).toContainText('N. Patel');

    // 5. Gated NCR closure now succeeds and stamps ATO parent_auth_hash
    await page.getByTestId('exec-subtab-ncrTracker').click();
    await page.getByRole('button', { name: /Close NCR \(SHA-256\)/i }).first().click();
    await expect(page.getByTestId('ncr-ledger-row').first()).toContainText('CLOSED');
    await expect(page.getByTestId('ncr-ledger-row').first()).toContainText('ATO: ATO-SSE-CHARTER-');

    // 6. Verify 360px mobile viewport on System Charter panel has zero horizontal overflow
    await page.getByTestId('exec-subtab-systemCharter').click();
    await page.setViewportSize({ width: 360, height: 800 });
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasOverflow).toBe(false);
    expect(consoleErrors).toEqual([]);
  });
});

