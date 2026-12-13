// Generates a synchronized 2 minute 30 second (150.0s) narrated executive demo MP4
// of the live 4-Pillar Enterprise Service Station Compliance Platform using
// Microsoft Edge Male Neural TTS (en-ZA-LukeNeural), Playwright Chromium capture, and FFmpeg.
// Usage: node scripts/create-demo-video.mjs

import { chromium } from '@playwright/test';
import { synthesizeNeuralSpeech } from '../api/tts.js';
import { execFileSync, spawn } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');

const TARGET_TOTAL_SEC = 150.0;
const PORT = 4173;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const TMP_DIR = join(ROOT, 'tmp-demo-build');
const RAW_DIR = join(TMP_DIR, 'raw');
const IN_APP_OUT = join(ROOT, 'public', 'demo', 'service-station-ohs-enterprise-demo.mp4');
const DESKTOP_OUT = 'C:\\Users\\Desigan Tharmen\\Desktop\\Service_Station_OHS_Enterprise_Demo_2m30s.mp4';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function resolveFfmpeg() {
  const out = execFileSync(
    'python',
    ['-c', 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())'],
    { encoding: 'utf8', cwd: ROOT }
  ).trim();
  if (!out || !existsSync(out)) {
    throw new Error(`imageio_ffmpeg binary not found: ${out}`);
  }
  return out;
}

function probeDurationSec(ffmpegExe, mediaPath) {
  let output = '';
  try {
    execFileSync(ffmpegExe, ['-i', mediaPath], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (err) {
    output = String(err.stderr || err.stdout || '');
  }
  const m = output.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!m) {
    throw new Error(`Unable to parse duration for ${mediaPath}`);
  }
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

async function ttsWithRetry(text, rate, attempts = 4) {
  let lastErr;
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await synthesizeNeuralSpeech({
        text,
        countryCode: 'ZA',
        lang: 'en',
        rate,
        voiceId: 'en-ZA-LukeNeural',
      });
      return res.audio;
    } catch (err) {
      lastErr = err;
      console.warn(`[tts] attempt ${i}/${attempts} failed: ${err?.message || err}`);
      await sleep(1200 * i);
    }
  }
  throw lastErr;
}

const SCENES = [
  {
    id: 1,
    label: 'SCENE 1 / 8 • EXECUTIVE OVERVIEW & PAN-AFRICAN LOCALIZATION',
    subtitle:
      'ErgoSafe Enterprise Forecourt Platform — 4 operational pillars, multi-brand presets, and 6-language male neural guidance.',
    narration:
      'Welcome to the ErgoSafe Enterprise Service Station Compliance Platform, consolidating forecourt safety, wetstock reconciliation, food hygiene, and statutory governance in a single operational tablet workspace across South Africa, Kenya, Tanzania, Uganda, and Ghana.',
  },
  {
    id: 2,
    label: 'SCENE 2 / 8 • PILLAR 1: TANK DIPPING & STRAPPING GUARDRAILS',
    subtitle:
      'Forecourt & Fuel Ops rejects corrupted or non-monotonic calibration tables before dip-to-litre math executes.',
    narration:
      'In Pillar One, Forecourt and Fuel Ops enforces deterministic tank calibration checks. Uploading an inverted strapping table triggers an immediate hard block, preventing corrupted millimeter-to-litre conversions from entering statutory wetstock ledgers.',
  },
  {
    id: 3,
    label: 'SCENE 3 / 8 • PILLAR 2: UNIVERSAL POS ADAPTER & WEBHOOK AUTH',
    subtitle:
      'Zero-friction connectors for WinBranch, ISIS, and Astron Dual-BOS (NAMOS + FreshStop Symphony) with station-ID verification.',
    narration:
      'Pillar Two connects directly to WinBranch, ISIS, and Astron dual back-office streams combining NAMOS and FreshStop Symphony. Mismatched station codes are rejected upfront, while authenticated webhook pushes return instant SHA-256 ingestion receipts.',
  },
  {
    id: 4,
    label: 'SCENE 4 / 8 • PILLAR 2: WETSTOCK BOUNDS & 3-STEP SHIFT CLOSURE',
    subtitle:
      'Late ATG merges preserve POS sales, while decoupled closure separates shift handover from supervisor variance resolution.',
    narration:
      'Shift closure follows a guided three-step sequence. Negative dips are hard-blocked, late tank gauge imports preserve existing pump sales totals, and unresolved variances lock the audit state to open investigation until an authorized supervisor signs off.',
  },
  {
    id: 5,
    label: 'SCENE 5 / 8 • PILLAR 3: R638 COLD-CHAIN & QSR FOOD SAFETY',
    subtitle:
      'Digital HACCP fridge and hot-holding telemetry automatically raises tracked non-conformance reports on temperature breach.',
    narration:
      'In Pillar Three, convenience store and quick-service food safety logs enforce Regulation R638 cold-chain tolerances. Any fridge breach automatically escalates into the executive non-conformance tracker with corrective action accountability.',
  },
  {
    id: 6,
    label: 'SCENE 6 / 8 • PILLAR 3: 3D INTERACTIVE ACADEMY & NON-SPARKING RULE',
    subtitle:
      'Six procedural WebGL training modules spotlight the non-sparking plastic spade and hard broom rule behind a 90% quiz gate.',
    narration:
      'Our three-dimensional interactive academy trains forecourt teams across six modules in six regional languages. Step six highlights why only a non-sparking plastic spade and hard-bristle broom may touch spilled hydrocarbons, backed by a ninety-percent completion gate.',
  },
  {
    id: 7,
    label: 'SCENE 7 / 8 • PILLAR 4: EXECUTIVE AUDIT LEDGER & MASTER OHS DOSSIER',
    subtitle:
      'Multi-site non-conformance tracking paired with the downloadable Global & Pan-African OHS and Food Safety Master File.',
    narration:
      'Pillar Four gives regional executives a live ledger of every open variance and food-safety breach alongside instant export of the site-generic ISO 45001, HACCP, and OHS Act Master Compliance Dossier.',
  },
  {
    id: 8,
    label: 'SCENE 8 / 8 • GOVERNANCE FIRST: DETERMINISTIC AUDIT INTEGRITY',
    subtitle:
      'ErgoSafe Enterprise Compliance — Deterministic Wetstock • Universal POS • 3D OHS Academy • Competent-Person Sign-Off.',
    narration:
      'Governance first: deterministic safety rules, multilingual male coaching, immutable audit records, and accountable competent-person sign-off across every service station.',
  },
];

async function synthesizeAndScheduleAudio(ffmpegExe) {
  let rate = 1.0;
  let clips = [];

  for (let pass = 0; pass < 3; pass++) {
    clips = [];
    let speechTotal = 0;
    console.log(`[audio] synthesizing 8 scenes (pass ${pass + 1}, rate=${rate})...`);

    for (const scene of SCENES) {
      const mp3Path = join(TMP_DIR, `scene-${scene.id}.mp3`);
      if (pass === 0 && existsSync(mp3Path) && statSync(mp3Path).size > 1000) {
        const dur = probeDurationSec(ffmpegExe, mp3Path);
        speechTotal += dur;
        clips.push({ scene, mp3Path, dur });
        console.log(`  scene ${scene.id} (cached): ${dur.toFixed(2)}s`);
        continue;
      }
      const audioBuf = await ttsWithRetry(scene.narration, rate);
      writeFileSync(mp3Path, audioBuf);
      const dur = probeDurationSec(ffmpegExe, mp3Path);
      speechTotal += dur;
      clips.push({ scene, mp3Path, dur });
      console.log(`  scene ${scene.id}: ${dur.toFixed(2)}s`);
    }

    const minPauses = (SCENES.length - 1) * 1.1 + 1.5;
    if (speechTotal + minPauses <= TARGET_TOTAL_SEC - 0.3) {
      break;
    }
    const factor = (speechTotal + minPauses) / (TARGET_TOTAL_SEC - 1.5);
    rate = Number(Math.min(1.22, Math.max(1.04, rate * factor)).toFixed(2));
    console.log(`[audio] speech total ${speechTotal.toFixed(2)}s too long; adjusting rate -> ${rate}`);
  }

  const totalSpeech = clips.reduce((s, c) => s + c.dur, 0);
  const tailSilence = 1.6;
  const remainingGapBudget = Math.max(2.0, TARGET_TOTAL_SEC - totalSpeech - tailSilence);
  const perGap = remainingGapBudget / (clips.length - 1);

  let cursor = 0.4;
  const schedule = clips.map((c, idx) => {
    const startSec = Number(cursor.toFixed(3));
    const endSec = Number((startSec + c.dur).toFixed(3));
    const slotEndSec =
      idx < clips.length - 1 ? Number((endSec + perGap).toFixed(3)) : TARGET_TOTAL_SEC;
    cursor = slotEndSec;
    return {
      ...c,
      startSec,
      startMs: Math.round(startSec * 1000),
      endSec,
      slotEndSec,
      slotEndMs: Math.round(slotEndSec * 1000),
    };
  });

  console.log('[audio] schedule:');
  for (const s of schedule) {
    console.log(
      `  Scene ${s.scene.id}: ${s.startSec.toFixed(2)}s -> ${s.endSec.toFixed(2)}s (slot ends ${s.slotEndSec.toFixed(2)}s)`
    );
  }

  // Build single 48kHz stereo 150.0s master WAV track
  const masterWav = join(TMP_DIR, 'master-audio.wav');
  const inputs = [];
  const filterParts = [];
  schedule.forEach((s, idx) => {
    inputs.push('-i', s.mp3Path);
    filterParts.push(
      `[${idx}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,adelay=${s.startMs}|${s.startMs}[a${idx}]`
    );
  });
  const mixInputs = schedule.map((_, idx) => `[a${idx}]`).join('');
  filterParts.push(
    `${mixInputs}amix=inputs=${schedule.length}:duration=longest:normalize=0,apad=whole_dur=${TARGET_TOTAL_SEC},atrim=0:${TARGET_TOTAL_SEC}[outa]`
  );

  execFileSync(
    ffmpegExe,
    ['-y', ...inputs, '-filter_complex', filterParts.join(';'), '-map', '[outa]', '-c:a', 'pcm_s16le', masterWav],
    { stdio: 'pipe' }
  );

  const masterDur = probeDurationSec(ffmpegExe, masterWav);
  console.log(`[audio] master-audio.wav ready (${masterDur.toFixed(2)}s)`);
  return { schedule, masterWav };
}

async function waitForServer(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // keep waiting
    }
    await sleep(400);
  }
  throw new Error(`Preview server did not become ready at ${url}`);
}

async function setBroadcastBanner(page, label, subtitle, sceneIndex, totalScenes) {
  await page
    .evaluate(
      ({ lbl, sub, idx, total }) => {
        let bar = document.getElementById('__exec_demo_banner');
        if (!bar) {
          bar = document.createElement('div');
          bar.id = '__exec_demo_banner';
          Object.assign(bar.style, {
            position: 'fixed',
            left: '20px',
            right: '20px',
            bottom: '16px',
            background: 'rgba(15, 23, 42, 0.92)',
            border: '2px solid rgba(217, 119, 6, 0.85)',
            borderRadius: '14px',
            padding: '12px 18px',
            color: '#F8FAFC',
            fontFamily: 'system-ui, -apple-system, Segoe UI, sans-serif',
            zIndex: '2147483647',
            boxShadow: '0 14px 36px rgba(0,0,0,0.55)',
            pointerEvents: 'none',
          });
          bar.innerHTML = `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:4px;">
              <span id="__exec_demo_lbl" style="font-size:12px;font-weight:800;letter-spacing:0.06em;color:#FBBF24;"></span>
              <span style="font-size:11px;font-weight:700;color:#34D399;">en-ZA-LukeNeural • LIVE PLATFORM DEMO</span>
            </div>
            <div id="__exec_demo_sub" style="font-size:15px;font-weight:600;line-height:1.35;color:#FFFFFF;"></div>
            <div style="margin-top:8px;height:4px;background:rgba(255,255,255,0.14);border-radius:99px;overflow:hidden;">
              <div id="__exec_demo_prog" style="height:100%;background:linear-gradient(90deg,#10B981,#F59E0B);width:0%;transition:width 0.4s ease;"></div>
            </div>
          `;
          document.body.appendChild(bar);
        }
        document.getElementById('__exec_demo_lbl').textContent = lbl;
        document.getElementById('__exec_demo_sub').textContent = sub;
        document.getElementById('__exec_demo_prog').style.width = `${Math.round((idx / total) * 100)}%`;
      },
      { lbl: label, sub: subtitle, idx: sceneIndex, total: totalScenes }
    )
    .catch(() => {});
}

async function runSceneAction(page, sceneId) {
  const T = { timeout: 6000 };
  if (sceneId === 1) {
    await page.getByTestId('lang-btn-XH').click(T).catch(() => {});
    await sleep(1600);
    await page.getByTestId('lang-btn-ZU').click(T).catch(() => {});
    await sleep(1600);
    await page.getByTestId('lang-btn-EN').click(T).catch(() => {});
    await sleep(1200);
  } else if (sceneId === 2) {
    await page.getByTestId('pillar-nav-forecourtOps').click(T);
    await page.getByTestId('forecourt-subtab-dipping').click(T);
    await sleep(1200);
    await page
      .getByTestId('strapping-table-textarea')
      .fill('0,0\n500,6000\n900,4000\n1500,19000', T);
    await sleep(800);
    await page.getByTestId('validate-strapping-btn').click(T);
    await sleep(1800);
    await page.getByTestId('strapping-validation-status').scrollIntoViewIfNeeded(T).catch(() => {});
  } else if (sceneId === 3) {
    await page.getByTestId('pillar-nav-shiftWetstock').click(T);
    await sleep(900);
    await page.getByTestId('shift-step-2').click(T);
    await sleep(800);
    await page.getByTestId('pos-vendor-btn-NAMOS').click(T);
    const rawBox = page.getByTestId('pos-primary-raw-textarea');
    const namosGood = await rawBox.inputValue(T);
    await rawBox.fill(namosGood.replaceAll('STN-ALPHA', 'WRONG-STATION'), T);
    await page.getByTestId('pos-parse-reconcile-btn').click(T);
    await sleep(2200);
    await rawBox.fill(namosGood, T);
    await page.getByTestId('pos-parse-reconcile-btn').click(T);
    await sleep(1200);
    await page.getByTestId('pos-test-webhook-btn').click(T);
    await sleep(1500);
  } else if (sceneId === 4) {
    await page.getByTestId('shift-step-1').click(T);
    await sleep(700);
    await page.getByTestId('wetstock-closing-dip-input').fill('-50', T);
    await page.getByTestId('wetstock-lock-rollover-btn').click(T);
    await sleep(2200);
    await page.getByTestId('wetstock-closing-dip-input').fill('9000', T);
    await page.getByTestId('shift-step-2').click(T);
    await sleep(700);
    await page.getByTestId('import-atg-merge-btn').click(T);
    await sleep(1800);
    await page.getByTestId('shift-step-3').click(T);
    await sleep(800);
    await page.getByTestId('close-shift-handover-btn').click(T);
    await sleep(2000);
    await page.getByTestId('supervisor-name-input').fill('D. Tharmen', T);
    await page
      .getByTestId('supervisor-root-cause-input')
      .fill('Line air pocket cleared & physical dip verified', T);
    await page.getByTestId('supervisor-resolve-variance-btn').click(T);
    await sleep(1200);
  } else if (sceneId === 5) {
    await page.getByTestId('pillar-nav-shopTraining').click(T);
    await page.getByTestId('shop-subtab-r638Haccp').click(T);
    await sleep(1200);
    await page.getByTestId('r638-temp-input').fill('11.5', T);
    await sleep(700);
    await page.getByTestId('r638-log-temp-btn').click(T);
    await sleep(1500);
    await page.getByTestId('r638-temp-feedback').scrollIntoViewIfNeeded(T).catch(() => {});
  } else if (sceneId === 6) {
    await page.getByTestId('shop-subtab-videoAcademy').click(T);
    await page.getByTestId('forecourt-3d-player').scrollIntoViewIfNeeded(T).catch(() => {});
    await sleep(1500);
    await page.getByTestId('3d-step-chip-6').click(T);
    await sleep(2200);
    await page.getByTestId('selected-hotspot-detail').scrollIntoViewIfNeeded(T).catch(() => {});
    await sleep(1800);
    await page.getByTestId('nelly-completion-summary-card').scrollIntoViewIfNeeded(T).catch(() => {});
  } else if (sceneId === 7) {
    await page.getByTestId('pillar-nav-executiveAudit').click(T);
    await page.getByTestId('exec-subtab-ncrTracker').click(T);
    await sleep(1800);
    await page.getByTestId('executive-ncr-ledger').scrollIntoViewIfNeeded(T).catch(() => {});
    await sleep(2200);
    await page
      .getByRole('link', { name: /Download Site-Generic Global OHS/i })
      .first()
      .scrollIntoViewIfNeeded(T)
      .catch(() => {});
  } else if (sceneId === 8) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' })).catch(() => {});
    await sleep(900);
    await page.getByTestId('exec-header-3d-tour-btn').click(T).catch(() => {});
    await sleep(2500);
  }
}

async function main() {
  rmSync(RAW_DIR, { recursive: true, force: true });
  mkdirSync(RAW_DIR, { recursive: true });
  mkdirSync(dirname(IN_APP_OUT), { recursive: true });

  const ffmpegExe = resolveFfmpeg();
  console.log(`[init] ffmpeg: ${ffmpegExe}`);

  if (process.env.SKIP_BUILD !== '1') {
    console.log('[build] running npm run build...');
    execFileSync('cmd.exe', ['/c', 'npm run build'], { cwd: ROOT, stdio: 'inherit' });
  } else {
    console.log('[build] SKIP_BUILD=1 set, reusing dist/');
  }

  const { schedule, masterWav } = await synthesizeAndScheduleAudio(ffmpegExe);

  console.log(`[preview] starting vite preview on port ${PORT}...`);
  const previewProc = spawn(
    'cmd.exe',
    ['/c', `npx vite preview --port ${PORT} --strictPort --host 127.0.0.1`],
    { cwd: ROOT, stdio: 'ignore' }
  );

  let browser;
  let context;
  let rawVideoPath = '';
  let leadTrimSec = 0;

  try {
    await waitForServer(BASE_URL);
    console.log('[preview] server ready');

    browser = await chromium.launch({
      headless: true,
    });
    context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      recordVideo: { dir: RAW_DIR, size: { width: 1280, height: 720 } },
    });

    const page = await context.newPage();
    const recordStartMs = Date.now();

    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('header', { timeout: 20000 });
    await sleep(400);

    const anchorMs = Date.now();
    leadTrimSec = Math.max(0, Number(((anchorMs - recordStartMs) / 1000).toFixed(3)));
    console.log(`[capture] app ready, leadTrimSec=${leadTrimSec}s`);

    for (let i = 0; i < schedule.length; i++) {
      const item = schedule[i];
      const waitBeforeStart = anchorMs + item.startMs - Date.now();
      if (waitBeforeStart > 0) await sleep(waitBeforeStart);

      console.log(`[capture] scene ${item.scene.id} start (${((Date.now() - anchorMs) / 1000).toFixed(1)}s)`);
      await setBroadcastBanner(
        page,
        item.scene.label,
        item.scene.subtitle,
        i + 1,
        schedule.length
      );

      try {
        await runSceneAction(page, item.scene.id);
      } catch (sceneErr) {
        console.warn(`[capture] scene ${item.scene.id} action warning: ${sceneErr?.message || sceneErr}`);
      }

      const holdUntilEnd = anchorMs + item.slotEndMs - Date.now();
      if (holdUntilEnd > 0) await sleep(holdUntilEnd);
      console.log(`[capture] scene ${item.scene.id} done (${((Date.now() - anchorMs) / 1000).toFixed(1)}s)`);
    }

    // Hold slightly past 150s so tpad/trim never runs short
    const finalExtra = anchorMs + (TARGET_TOTAL_SEC * 1000 + 800) - Date.now();
    if (finalExtra > 0) await sleep(finalExtra);

    rawVideoPath = await page.video().path();
    await context.close();
    context = null;
    await browser.close();
    browser = null;
  } finally {
    if (context) await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    try {
      execFileSync('taskkill', ['/PID', String(previewProc.pid), '/T', '/F'], { stdio: 'ignore' });
    } catch {
      previewProc.kill();
    }
  }

  if (!existsSync(rawVideoPath)) {
    const files = readdirSync(RAW_DIR).filter((f) => f.endsWith('.webm'));
    if (!files.length) throw new Error('No recorded WebM video found');
    rawVideoPath = join(RAW_DIR, files[0]);
  }

  console.log(`[mux] encoding final 150.0s H.264 MP4 from ${rawVideoPath}...`);
  execFileSync(
    ffmpegExe,
    [
      '-y',
      '-ss',
      String(leadTrimSec),
      '-i',
      rawVideoPath,
      '-i',
      masterWav,
      '-map',
      '0:v:0',
      '-map',
      '1:a:0',
      '-vf',
      'tpad=stop_mode=clone:stop_duration=4,scale=1280:720:flags=lanczos',
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '23',
      '-pix_fmt',
      'yuv420p',
      '-r',
      '30',
      '-c:a',
      'aac',
      '-b:a',
      '160k',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-movflags',
      '+faststart',
      '-t',
      String(TARGET_TOTAL_SEC),
      IN_APP_OUT,
    ],
    { stdio: 'inherit' }
  );

  copyFileSync(IN_APP_OUT, DESKTOP_OUT);

  const appStat = statSync(IN_APP_OUT);
  const deskStat = statSync(DESKTOP_OUT);
  const finalDur = probeDurationSec(ffmpegExe, IN_APP_OUT);
  console.log(`[done] in-app: ${IN_APP_OUT} (${(appStat.size / (1024 * 1024)).toFixed(2)} MB, ${finalDur.toFixed(2)}s)`);
  console.log(`[done] desktop: ${DESKTOP_OUT} (${(deskStat.size / (1024 * 1024)).toFixed(2)} MB)`);

  rmSync(TMP_DIR, { recursive: true, force: true });
  console.log('[cleanup] removed tmp-demo-build');
}

main().catch((err) => {
  console.error('[create-demo-video] FAILED:', err);
  process.exit(1);
});

