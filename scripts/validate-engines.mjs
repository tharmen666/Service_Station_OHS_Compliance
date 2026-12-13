import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

// Bundle the two TypeScript engines to a temporary ESM bundle for Node execution
const tmpBundle = '.tmp-validate-engines.mjs';

try {
  await build({
    stdin: {
      contents: `
        export * from './src/lib/pos-ingestion-adapter.ts';
        export * from './src/lib/wetstock-engine.ts';
        export * from './src/lib/wetstockAuditLedger.ts';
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

  // 1. Test WinBranch (BP/Engen) CSV parsing & normalization
  const wbCsv = mod.generateSamplePosExport('WINBRANCH', 'CSV');
  const wbPayload = mod.parseCsvShiftExport(wbCsv, 'WINBRANCH');
  assert.equal(wbPayload.sourceVendor, 'WINBRANCH');
  assert.equal(wbPayload.tankReadings.length, 2);
  assert.equal(wbPayload.nozzleTotalizers.length, 2);
  assert.equal(wbPayload.shopSales.totalShopSalesLocal, 33500);

  // 2. Test ISIS (TotalEnergies) XML parsing & normalization
  const isisXml = mod.generateSamplePosExport('ISIS', 'XML');
  const isisPayload = mod.parseXmlShiftExport(isisXml, 'ISIS');
  assert.equal(isisPayload.sourceVendor, 'ISIS');
  assert.equal(isisPayload.siteCode, 'TOT-ZA-005');
  assert.equal(isisPayload.tankReadings.length, 2);
  assert.equal(isisPayload.fuelSalesByGrade.length, 2);

  // 3. Test Astron Energy Dual-System Merge: NAMOS (Forecourt) + SYMPHONY (FreshStop Shop/QSR)
  const namosCsv = mod.generateSamplePosExport('NAMOS', 'CSV');
  const symphonyCsv = mod.generateSamplePosExport('SYMPHONY', 'CSV');
  const namosPayload = mod.autoDetectVendorAndParse(namosCsv, 'namos_shift.csv');
  const symphonyPayload = mod.autoDetectVendorAndParse(symphonyCsv, 'symphony_freshstop.csv');
  const mergedAstron = mod.mergeShiftReconciliationStreams(namosPayload, symphonyPayload);
  assert.deepEqual(mergedAstron.sourceVendors, ['NAMOS', 'SYMPHONY']);
  assert.equal(mergedAstron.tankReadings.length, 2);
  assert.equal(mergedAstron.shopSales.totalShopSalesLocal, 42500);
  assert.equal(mergedAstron.expectedTotalLocal, 195750 + 42500);
  assert.equal(mergedAstron.cashVarianceLocal, 0);

  // 4. Test SmartFuel, Gilbarco, Tokheim, Generic CSV
  const sfPayload = mod.parseCsvShiftExport(mod.generateSamplePosExport('SMARTFUEL', 'CSV'), 'SMARTFUEL');
  assert.equal(sfPayload.sourceVendor, 'SMARTFUEL');
  const gilPayload = mod.parseXmlShiftExport(mod.generateSamplePosExport('GILBARCO', 'XML'), 'GILBARCO');
  assert.equal(gilPayload.sourceVendor, 'GILBARCO');
  const tokPayload = mod.parseXmlShiftExport(mod.generateSamplePosExport('TOKHEIM', 'XML'), 'TOKHEIM');
  assert.equal(tokPayload.sourceVendor, 'TOKHEIM');

  // 5. Test Tank Strapping Interpolation (mm -> Litres)
  const l0 = mod.convertDipMmToLitres(0, 30000);
  const l900 = mod.convertDipMmToLitres(900, 30000);
  const l1050 = mod.convertDipMmToLitres(1050, 30000);
  const l2400 = mod.convertDipMmToLitres(2400, 30000);
  assert.equal(l0, 0);
  assert.equal(l900, 9600);
  assert.equal(l1050, 12100);
  assert.equal(l2400, 30000);

  // 6. Test 15°C Thermal Expansion Compensation
  const petrolHot = mod.compensateVolumeTo15C(10000, 25, 'ULP_95');
  assert.equal(petrolHot.alpha, 0.0012);
  assert.equal(petrolHot.compensated15CLitres, 9880);
  const dieselCold = mod.compensateVolumeTo15C(10000, 10, 'DIESEL_50PPM');
  assert.equal(dieselCold.alpha, 0.00085);
  assert.equal(dieselCold.compensated15CLitres, 10042.5);

  // 7. Test Pre-Offload Safety Gate & BOL Shortage NCR
  const blockedGate = mod.evaluatePreOffloadSafetyGate({
    tankId: 'TK-01',
    tankGrade: 'ULP_95',
    bolGrade: 'DIESEL_50PPM',
    tankCapacityLitres: 30000,
    preDropLitres: 20000,
    bolLitres: 15000,
    earthingGrounded: false,
    spillKitStaged: true,
    fireExtinguishersPositioned: true,
    drainIsolationClosed: true,
  });
  assert.equal(blockedGate.passed, false);
  assert.ok(blockedGate.blockingReasons.length >= 3);

  const bolShortage = mod.verifyTankerDeliveryBol({
    siteCode: 'STN-ALPHA',
    tankId: 'TK-01',
    bolReference: 'BOL-TEST-99',
    fuelGrade: 'ULP_95',
    tankCapacityLitres: 30000,
    preDropLitres: 5000,
    postDropLitres: 19600,
    salesDuringDropLitres: 0,
    bolLitres: 15000,
    bolTemperatureC: 15,
    tankTemperatureC: 15,
    safetyGate: {
      bolGrade: 'ULP_95',
      earthingGrounded: true,
      spillKitStaged: true,
      fireExtinguishersPositioned: true,
      drainIsolationClosed: true,
    },
  });
  assert.equal(bolShortage.status, 'SHORTAGE_NCR');
  assert.ok(bolShortage.ncr && bolShortage.ncr.category === 'BOL_SHORTAGE');

  // 8. Test Shift Cash-Up, Wetstock Variance, SIR 30-Day Drift, Nozzle Drift, Water Ingress & Auto-NCRs
  const manualBreach = mod.buildManualQuickEntryPayload({
    siteCode: 'STN-ALPHA',
    shiftId: 'SHF-BREACH-01',
    cashierOrSupervisor: 'Tester',
    tankReadings: [
      {
        tankId: 'TK-01',
        fuelGrade: 'ULP_95',
        tankCapacityLitres: 30000,
        openingLitres: 15000,
        deliveryLitres: 5000,
        closingAtgLitres: 14800, // Book = 15000 + 5000 - 5000 = 15000 => -200L (-4.0%)
        waterLevelMm: 18, // > 15mm limit for ULP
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
        closingTotalizerLitres: 105000,
        pumpTestReturnLitres: 0,
        unitPriceLocal: 22.5,
      },
    ],
    fuelSalesByGrade: [
      {
        fuelGrade: 'ULP_95',
        posLitresSold: 4950, // -50L (-1.0%) nozzle drift
        posSalesValueLocal: 111375,
        driveOffLitres: 0,
        driveOffValueLocal: 0,
      },
    ],
    shopSales: {
      convenienceSalesLocal: 1000,
      qsrFoodSalesLocal: 0,
      lubricantsAndGasLocal: 0,
      totalShopSalesLocal: 1000,
    },
    tenders: {
      cashDropsLocal: 112000, // Short by 375
      cashOnHandLocal: 0,
      speedpointCardLocal: 0,
      fleetCardLocal: 0,
      eftLocal: 0,
      vouchersLocal: 0,
    },
  });

  const report = mod.reconcileShift(manualBreach, {
    rolling30DayHistory: [
      {
        tankId: 'TK-01',
        cumulative30DayVarianceLitres: -900,
        cumulative30DayThroughputLitres: 80000,
      },
    ],
  });

  assert.equal(report.overallStatus, 'CRITICAL_BREACH');
  assert.equal(report.tankResults[0].bookStockLitres, 15000);
  assert.equal(report.tankResults[0].varianceLitres, -200);
  assert.equal(report.tankResults[0].variancePercent, -4);
  assert.equal(report.tankResults[0].dailyThresholdBreached, true);
  assert.equal(report.tankResults[0].rolling30DayBreached, true);
  assert.equal(report.tankResults[0].waterStatus.status, 'CRITICAL');
  assert.equal(report.gradeMeterComparison[0].driftFlagged, true);
  assert.equal(report.cashUpSummary.withinTolerance, false);

  const ncrCategories = new Set(report.generatedNcrs.map((n) => n.category));
  assert.ok(ncrCategories.has('WETSTOCK_VARIANCE'));
  assert.ok(ncrCategories.has('SIR_30DAY_DRIFT'));
  assert.ok(ncrCategories.has('WATER_INGRESS'));
  assert.ok(ncrCategories.has('NOZZLE_METER_DRIFT'));
  assert.ok(ncrCategories.has('CASH_UP_VARIANCE'));

  // 9. Guardrail Scenario 1: Station ID mismatch & Duplicate Waybill Hard Blocks
  const mismatchCheck = mod.validateWebhookPayload(
    {
      rawContent: mod.generateSamplePosExport('WINBRANCH', 'CSV', 'STN-OTHER'),
      vendor: 'WINBRANCH',
      siteCode: 'STN-OTHER',
    },
    { expectedSiteCode: 'STN-ALPHA' }
  );
  assert.equal(mismatchCheck.valid, false);
  assert.equal(mismatchCheck.code, 'STATION_ID_MISMATCH');

  const firstWbRes = mod.validateWebhookPayload(
    {
      rawContent: [
        'RECORD_TYPE,SITE_CODE,SHIFT_ID,TANK_ID,GRADE,CAPACITY_L,OPEN_L,DELIVERY_L,WAYBILL_REF,CLOSE_ATG_L,WATER_MM,TEMP_C',
        'TANK,STN-ALPHA,SHF-G1,TK-01,ULP_95,30000,10000,8000,WB-DEDUP-9001,18000,2,15',
      ].join('\n'),
      siteCode: 'STN-ALPHA',
    },
    { expectedSiteCode: 'STN-ALPHA', existingWaybills: [] }
  );
  assert.equal(firstWbRes.valid, true);

  const dupWbRes = mod.validateWebhookPayload(
    {
      rawContent: [
        'RECORD_TYPE,SITE_CODE,SHIFT_ID,TANK_ID,GRADE,CAPACITY_L,OPEN_L,DELIVERY_L,WAYBILL_REF,CLOSE_ATG_L,WATER_MM,TEMP_C',
        'TANK,STN-ALPHA,SHF-G2,TK-01,ULP_95,30000,18000,8000,WB-DEDUP-9001,26000,2,15',
      ].join('\n'),
      siteCode: 'STN-ALPHA',
    },
    { expectedSiteCode: 'STN-ALPHA', existingWaybills: ['WB-DEDUP-9001'] }
  );
  assert.equal(dupWbRes.valid, false);
  assert.equal(dupWbRes.code, 'DUPLICATE_WAYBILL');

  // 10. Guardrail Scenario 2: Order-independent POS -> ATG merge preserves POS sales volumes
  const posFirst = mod.parseCsvShiftExport(
    mod.generateSamplePosExport('NAMOS', 'CSV', 'STN-ALPHA'),
    'NAMOS',
    { siteCode: 'STN-ALPHA' }
  );
  const atgSecond = mod.parseCsvShiftExport(
    mod.generateSampleAtgOnlyExport('STN-ALPHA', 'SHF-AST-01'),
    'GENERIC_CSV',
    { siteCode: 'STN-ALPHA' }
  );
  const mergedOrderInd = mod.mergeShiftPayloadsOrderIndependent(posFirst, atgSecond);
  assert.equal(
    mergedOrderInd.fuelSalesByGrade.reduce((s, g) => s + g.posLitresSold, 0),
    9000,
    'Importing ATG after POS must preserve 9,000L POS fuel sales'
  );
  assert.equal(mergedOrderInd.tankReadings[0].closingAtgLitres, 19475);

  // 11. Guardrail Scenario 3: Physical tank bounds & strapping table monotonicity validation
  assert.throws(
    () =>
      mod.reconcileShift({
        ...manualBreach,
        tankReadings: [{ ...manualBreach.tankReadings[0], closingAtgLitres: -25 }],
      }),
    /INVALID_TANK_BOUNDS/
  );
  assert.throws(
    () =>
      mod.reconcileShift({
        ...manualBreach,
        tankReadings: [{ ...manualBreach.tankReadings[0], closingAtgLitres: 35000 }], // capacity is 30000
      }),
    /INVALID_TANK_BOUNDS/
  );
  const invertedStrapping = mod.parseAndValidateStrappingCsv('0,0\n500,5000\n900,3200\n1500,19000');
  assert.equal(invertedStrapping.valid, false);
  assert.ok(invertedStrapping.errors[0].includes('INVALID_STRAPPING_TABLE'));
  assert.throws(
    () =>
      mod.convertDipMmToLitres(500, 30000, [
        { mm: 0, litres: 0 },
        { mm: 500, litres: 5000 },
        { mm: 900, litres: 3200 },
      ]),
    /INVALID_STRAPPING_TABLE/
  );

  // 12. Guardrail Scenario 4: Decoupled shift handover vs variance investigation resolution
  mod.clearWetstockAuditLedger();
  const openedHandover = mod.closeShiftHandover({
    siteCode: 'STN-ALPHA',
    shiftId: 'SHF-AUDIT-01',
    handoverClosedBy: 'Cashier 1',
    assignedOwner: 'Sec 16.2 Site Lead',
    varianceLitres: -185,
    varianceValueLocal: -4162.5,
    currency: 'ZAR',
    hasOpenDiscrepancy: true,
  });
  assert.equal(openedHandover.auditEvent.eventType, 'VARIANCE_OPEN_INVESTIGATION');
  assert.equal(openedHandover.record.followUpStatus, 'OPEN_INVESTIGATION');

  const resolvedHandover = mod.resolveVarianceInvestigation(openedHandover.record.id, {
    supervisorName: 'D. Tharmen',
    rootCause: 'Thermal density offset verified',
    correctiveAction: 'Calibration checked',
  });
  assert.equal(resolvedHandover.auditEvent.eventType, 'VARIANCE_RESOLVED');
  assert.equal(resolvedHandover.record.followUpStatus, 'RESOLVED');

  // 13. Hardened evaluateWetstockDeterministic boundary & NaN/Infinity/tolerance/zero-sales checks
  const detBase = {
    siteId: 'STN-ALPHA',
    tankId: 'TK-01',
    shiftId: 'SHF-DET-01',
    tankCapacityL: 30000,
    openingL: 15000,
    deliveriesL: 5000,
    meteredSalesL: 4000,
    physicalClosingL: 15990,
    tolerancePct: 0.005, // 0.5%
  };

  const detOk = mod.evaluateWetstockDeterministic(detBase);
  assert.equal(detOk.valid, true);
  assert.equal(detOk.bookClosingL, 16000);
  assert.equal(detOk.varianceL, -10);
  assert.equal(detOk.variancePct, 0.0025);
  assert.equal(detOk.status, 'IN_TOLERANCE');

  const detBreach = mod.evaluateWetstockDeterministic({ ...detBase, physicalClosingL: 15900 });
  assert.equal(detBreach.valid, true);
  assert.equal(detBreach.varianceL, -100);
  assert.equal(detBreach.variancePct, 0.025);
  assert.equal(detBreach.status, 'OUT_OF_TOLERANCE');

  assert.equal(
    mod.evaluateWetstockDeterministic({ ...detBase, physicalClosingL: Number.NaN }).errorCode,
    'NON_FINITE_INPUT'
  );
  assert.equal(
    mod.evaluateWetstockDeterministic({ ...detBase, openingL: Number.POSITIVE_INFINITY }).errorCode,
    'NON_FINITE_INPUT'
  );
  assert.equal(
    mod.evaluateWetstockDeterministic({ ...detBase, tankCapacityL: 0 }).errorCode,
    'INVALID_TANK_CAPACITY'
  );
  assert.equal(
    mod.evaluateWetstockDeterministic({ ...detBase, tolerancePct: -0.01 }).errorCode,
    'INVALID_TOLERANCE'
  );
  assert.equal(
    mod.evaluateWetstockDeterministic({ ...detBase, tolerancePct: 1.5 }).errorCode,
    'INVALID_TOLERANCE'
  );
  assert.equal(
    mod.evaluateWetstockDeterministic({ ...detBase, meteredSalesL: -1 }).errorCode,
    'NEGATIVE_VOLUME_INVALID'
  );
  assert.equal(
    mod.evaluateWetstockDeterministic({ ...detBase, physicalClosingL: 31000 }).errorCode,
    'MANUAL_READING_EXCEEDS_CAPACITY'
  );
  assert.equal(
    mod.evaluateWetstockDeterministic({ ...detBase, deliveriesL: 32000 }).errorCode,
    'DELIVERY_EXCEEDS_CAPACITY'
  );

  // Zero-sales static check: strict by default, respects optional staticToleranceL when set
  const zeroSalesStrict = mod.evaluateWetstockDeterministic({
    ...detBase,
    deliveriesL: 0,
    meteredSalesL: 0,
    physicalClosingL: 14998,
  });
  assert.equal(zeroSalesStrict.variancePct, 1);
  assert.equal(zeroSalesStrict.status, 'OUT_OF_TOLERANCE');

  const zeroSalesWithStaticTol = mod.evaluateWetstockDeterministic({
    ...detBase,
    deliveriesL: 0,
    meteredSalesL: 0,
    physicalClosingL: 14998,
    staticToleranceL: 5,
  });
  assert.equal(zeroSalesWithStaticTol.status, 'IN_TOLERANCE');

  console.log('ALL DETERMINISTIC WETSTOCK, POS ADAPTER & GUARDRAIL ASSERTIONS PASSED!');
} finally {
  if (fs.existsSync(tmpBundle)) {
    fs.unlinkSync(tmpBundle);
  }
}
