import { test, expect } from '@playwright/test';

test.describe('Fuel-Retail Wetstock Guardrails, Order-Independent Sync & 3-Step Shift Closure', () => {
  test('1. Serverless /api/v1/pos/shift-ingest enforces Station ID, Duplicate Waybill, Tank Bounds, Strapping Table & POS->ATG Preservation', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const authHeaders = {
      'x-api-key': 'DEMO-POS-KEY-STN-ALPHA',
      'x-tenant-id': 'STN-ALPHA',
    };

    // Reset server shift store for deterministic repeated runs
    const resetRes = await page.request.post('/api/v1/pos/shift-ingest', {
      headers: authHeaders,
      data: { resetShiftState: true },
    });
    expect(resetRes.status()).toBe(200);

    // 1. Station ID mismatch hard block -> HTTP 422 STATION_ID_MISMATCH
    const mismatchRes = await page.request.post('/api/v1/pos/shift-ingest', {
      headers: authHeaders,
      data: {
        vendor: 'WINBRANCH',
        siteCode: 'STN-BRAVO',
        rawContent: [
          'REC_TYPE,SITE_CODE,SHIFT_ID,TANK_ID,PRODUCT_CODE,CAPACITY_L,OPENING_VOL,RECEIPTS_VOL,CLOSING_ATG_VOL,WATER_MM,TEMP_C',
          'TANK,STN-BRAVO,SHF-X1,TK-01,ULP_95,30000,15000,0,15000,2,15',
        ].join('\n'),
      },
    });
    expect(mismatchRes.status()).toBe(422);
    const mismatchJson = await mismatchRes.json();
    expect(mismatchJson.code).toBe('STATION_ID_MISMATCH');

    // 2. Inverted strapping table -> HTTP 422 INVALID_STRAPPING_TABLE
    const badStrapRes = await page.request.post('/api/v1/pos/shift-ingest', {
      headers: authHeaders,
      data: {
        siteCode: 'STN-ALPHA',
        shiftId: 'SHF-STRAP-1',
        strappingTable: [
          { mm: 0, litres: 0 },
          { mm: 500, litres: 8000 },
          { mm: 900, litres: 5000 },
        ],
        tankReadings: [
          {
            tankId: 'TK-01',
            fuelGrade: 'ULP_95',
            tankCapacityLitres: 30000,
            openingLitres: 10000,
            deliveryLitres: 0,
            closingAtgLitres: 10000,
            waterLevelMm: 2,
            temperatureC: 15,
          },
        ],
        nozzleTotalizers: [],
        tenders: { cashDropsLocal: 0, cashOnHandLocal: 0, speedpointCardLocal: 0, fleetCardLocal: 0, eftLocal: 0, vouchersLocal: 0 },
      },
    });
    expect(badStrapRes.status()).toBe(422);
    expect((await badStrapRes.json()).code).toBe('INVALID_STRAPPING_TABLE');

    // 3. Negative & Over-capacity tank readings -> HTTP 422 INVALID_TANK_BOUNDS
    const negRes = await page.request.post('/api/v1/pos/shift-ingest', {
      headers: authHeaders,
      data: {
        siteCode: 'STN-ALPHA',
        shiftId: 'SHF-NEG-1',
        tankReadings: [
          {
            tankId: 'TK-01',
            fuelGrade: 'ULP_95',
            tankCapacityLitres: 30000,
            openingLitres: 10000,
            deliveryLitres: 0,
            closingAtgLitres: -50,
            waterLevelMm: 2,
            temperatureC: 15,
          },
        ],
        nozzleTotalizers: [],
        tenders: { cashDropsLocal: 0, cashOnHandLocal: 0, speedpointCardLocal: 0, fleetCardLocal: 0, eftLocal: 0, vouchersLocal: 0 },
      },
    });
    expect(negRes.status()).toBe(422);
    expect((await negRes.json()).code).toBe('INVALID_TANK_BOUNDS');

    const overCapRes = await page.request.post('/api/v1/pos/shift-ingest', {
      headers: authHeaders,
      data: {
        siteCode: 'STN-ALPHA',
        shiftId: 'SHF-OVER-1',
        tankReadings: [
          {
            tankId: 'TK-01',
            fuelGrade: 'ULP_95',
            tankCapacityLitres: 30000,
            openingLitres: 10000,
            deliveryLitres: 0,
            closingAtgLitres: 34500,
            waterLevelMm: 2,
            temperatureC: 15,
          },
        ],
        nozzleTotalizers: [],
        tenders: { cashDropsLocal: 0, cashOnHandLocal: 0, speedpointCardLocal: 0, fleetCardLocal: 0, eftLocal: 0, vouchersLocal: 0 },
      },
    });
    expect(overCapRes.status()).toBe(422);
    expect((await overCapRes.json()).code).toBe('INVALID_TANK_BOUNDS');

    // 4. First POS push with waybill + sales -> 200 OK
    const posPushRes = await page.request.post('/api/v1/pos/shift-ingest', {
      headers: authHeaders,
      data: {
        siteCode: 'STN-ALPHA',
        shiftId: 'SHF-ORDER-1',
        deliveries: [{ waybillRef: 'WB-E2E-8801', tankId: 'TK-01', fuelGrade: 'ULP_95', deliveryLitres: 5000 }],
        tankReadings: [
          {
            tankId: 'TK-01',
            fuelGrade: 'ULP_95',
            tankCapacityLitres: 30000,
            openingLitres: 15000,
            deliveryLitres: 5000,
            closingAtgLitres: 16000,
            waterLevelMm: 2,
            temperatureC: 15,
          },
        ],
        nozzleTotalizers: [
          {
            nozzleId: 'NZ-01',
            pumpNumber: 1,
            tankId: 'TK-01',
            fuelGrade: 'ULP_95',
            openingTotalizerLitres: 100000,
            closingTotalizerLitres: 104000,
            pumpTestReturnLitres: 0,
            unitPriceLocal: 22.5,
          },
        ],
        fuelSalesByGrade: [
          { fuelGrade: 'ULP_95', posLitresSold: 4000, posSalesValueLocal: 90000, driveOffLitres: 0, driveOffValueLocal: 0 },
        ],
        tenders: { cashDropsLocal: 90000, cashOnHandLocal: 0, speedpointCardLocal: 0, fleetCardLocal: 0, eftLocal: 0, vouchersLocal: 0 },
      },
    });
    expect(posPushRes.status()).toBe(200);

    // 5. Subsequent ATG-only import for same shift (0 nozzle/POS sales + discrepant closing dip -> VARIANCE_OPEN_INVESTIGATION) preserves 4,000L POS sales
    const atgPushRes = await page.request.post('/api/v1/pos/shift-ingest', {
      headers: authHeaders,
      data: {
        siteCode: 'STN-ALPHA',
        shiftId: 'SHF-ORDER-1',
        tankReadings: [
          {
            tankId: 'TK-01',
            fuelGrade: 'ULP_95',
            tankCapacityLitres: 30000,
            openingLitres: 0,
            deliveryLitres: 0,
            closingAtgLitres: 15600,
            waterLevelMm: 2,
            temperatureC: 15,
          },
        ],
        nozzleTotalizers: [],
        fuelSalesByGrade: [],
        tenders: { cashDropsLocal: 0, cashOnHandLocal: 0, speedpointCardLocal: 0, fleetCardLocal: 0, eftLocal: 0, vouchersLocal: 0 },
      },
    });
    expect(atgPushRes.status()).toBe(200);
    const atgJson = await atgPushRes.json();
    expect(atgJson.payload.fuelSalesByGrade[0].posLitresSold).toBe(4000);
    expect(atgJson.reconciliation.tankResults[0].netDispensedLitres).toBe(4000);
    expect(atgJson.auditEventType).toBe('VARIANCE_OPEN_INVESTIGATION');
    expect(atgJson.followUpStatus).toBe('OPEN_INVESTIGATION');

    // 6. Duplicate waybill replay -> HTTP 409 DUPLICATE_WAYBILL
    const dupWaybillRes = await page.request.post('/api/v1/pos/shift-ingest', {
      headers: authHeaders,
      data: {
        siteCode: 'STN-ALPHA',
        shiftId: 'SHF-ORDER-2',
        deliveries: [{ waybillRef: 'WB-E2E-8801', tankId: 'TK-01', fuelGrade: 'ULP_95', deliveryLitres: 5000 }],
        tankReadings: [
          {
            tankId: 'TK-01',
            fuelGrade: 'ULP_95',
            tankCapacityLitres: 30000,
            openingLitres: 15000,
            deliveryLitres: 5000,
            closingAtgLitres: 16000,
            waterLevelMm: 2,
            temperatureC: 15,
          },
        ],
        nozzleTotalizers: [],
        tenders: { cashDropsLocal: 0, cashOnHandLocal: 0, speedpointCardLocal: 0, fleetCardLocal: 0, eftLocal: 0, vouchersLocal: 0 },
      },
    });
    expect(dupWaybillRes.status()).toBe(409);
    expect((await dupWaybillRes.json()).code).toBe('DUPLICATE_WAYBILL');
  });

  test('2. UI 3-Step Shift Closure, Station Mismatch/Bounds Blocks, POS->ATG Merge, Strapping Monotonicity & Supervisor Sign-Off', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !msg.text().includes('fonts.gstatic.com')) {
        consoleErrors.push(msg.text());
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    // Check Pillar 1: Negative dip & inverted strapping table rejection
    await page.getByTestId('pillar-nav-forecourtOps').click();
    await page.getByTestId('forecourt-subtab-dipping').click();
    await page.getByTestId('strapping-table-textarea').fill('0,0\n500,6000\n900,4000\n1500,19000');
    await page.getByTestId('validate-strapping-btn').click();
    await expect(page.getByTestId('strapping-validation-status')).toContainText('INVALID_STRAPPING_TABLE');

    // Pillar 2: Guided 3-step shift closure flow
    await page.getByTestId('pillar-nav-shiftWetstock').click();
    await expect(page.getByTestId('guided-shift-closure-flow')).toBeVisible();
    await expect(page.getByTestId('shift-step-1')).toBeVisible();
    await expect(page.getByTestId('shift-step-2')).toBeVisible();
    await expect(page.getByTestId('shift-step-3')).toBeVisible();

    // Step 1: Negative/over-capacity dip blocks shift rollover
    await page.getByTestId('wetstock-closing-dip-input').fill('-50');
    await page.getByTestId('wetstock-lock-rollover-btn').click();
    await expect(page.getByTestId('dual-mode-bounds-error')).toContainText('INVALID_TANK_BOUNDS');

    // Step 2: Station ID mismatch block -> POS sales import -> ATG late import preserving POS sales
    await page.getByTestId('shift-step-2').click();
    await page.getByTestId('pos-vendor-btn-NAMOS').click();
    const namosGood = await page.getByTestId('pos-primary-raw-textarea').inputValue();
    await page.getByTestId('pos-primary-raw-textarea').fill(namosGood.replaceAll('STN-ALPHA', 'WRONG-STATION'));
    await page.getByTestId('pos-parse-reconcile-btn').click();
    await expect(page.getByTestId('pos-guardrail-error')).toContainText('STATION_ID_MISMATCH');

    // Restore valid active station POS stream and import POS first
    await page.getByTestId('pos-primary-raw-textarea').fill(namosGood);
    await page.getByTestId('pos-parse-reconcile-btn').click();
    await expect(page.getByTestId('recon-fuel-pos-revenue')).toContainText('195,750');

    // Import subsequent ATG reading -> POS sales revenue MUST remain preserved and discrepancy detected
    await page.getByTestId('import-atg-merge-btn').click();
    await expect(page.getByTestId('atg-merge-status')).toContainText('9,000 L');
    await expect(page.getByTestId('recon-fuel-pos-revenue')).toContainText('195,750');

    // Step 3: Close Shift Handover with open variance -> VARIANCE_OPEN_INVESTIGATION -> Supervisor Sign-Off -> VARIANCE_RESOLVED
    await page.getByTestId('shift-step-3').click();
    await page.getByTestId('close-shift-handover-btn').click();
    await expect(page.getByTestId('step3-handover-status')).toContainText('VARIANCE_OPEN_INVESTIGATION');
    await expect(page.getByTestId('handover-ledger-record').first()).toContainText('VARIANCE_OPEN_INVESTIGATION');

    // Explicit authorized supervisor investigation resolution
    await page.getByTestId('supervisor-name-input').fill('D. Tharmen');
    await page.getByTestId('supervisor-root-cause-input').fill('Line air pocket cleared & dip confirmed');
    await page.getByTestId('supervisor-resolve-variance-btn').click();
    await expect(page.getByTestId('step3-handover-status')).toContainText('VARIANCE_RESOLVED');
    await expect(page.getByTestId('audit-event-trail')).toContainText('VARIANCE_RESOLVED');

    // Check zero overflow on 360px mobile
    await page.setViewportSize({ width: 360, height: 800 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);
    expect(consoleErrors).toEqual([]);
  });
});

