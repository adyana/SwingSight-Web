/**
 * Real-video validation harness (see docs/VALIDATION-2026-12-15.md).
 *
 * Usage:
 *   npm run build && PORT=3107 NODE_ENV=production node dist/server.cjs &
 *   VIDEO_DIR=/path/to/videos node scripts/validate-videos.mjs
 *
 * Env: SWINGSIGHT_BASE (default http://localhost:3107),
 *      VIDEO_DIR (default ./validation-videos) containing
 *        suvichaya-trim.mp4, kanagawa.webm, man-practice.webm,
 *      VALIDATION_OUT (default ./validation-output),
 *      ONLY_BASELINE=1 to run just the UI smoke pass.
 * Uses the system Chrome via Playwright (`channel: 'chrome'`).
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.SWINGSIGHT_BASE ?? 'http://localhost:3107';
const OUT = process.env.VALIDATION_OUT ?? './validation-output';
const VIDEO_DIR = process.env.VIDEO_DIR ?? './validation-videos';
const VIDEOS = [
  { id: 'suvichaya', file: path.join(VIDEO_DIR, 'suvichaya-trim.mp4'), angle: 'portrait-large (driver, close)' },
  { id: 'kanagawa', file: path.join(VIDEO_DIR, 'kanagawa.webm'), angle: 'elevated rear, golfer ~25% frame height' },
  { id: 'man-practice', file: path.join(VIDEO_DIR, 'man-practice.webm'), angle: 'wide, golfer ~15% frame height' },
];
// Optional L1 corpus: EXTRA_VIDEO_DIR adds every other .mp4/.webm in that
// directory as a case (e.g. the Pexels clips fetched by fetch-corpus.mjs).
const EXTRA_DIR = process.env.EXTRA_VIDEO_DIR;
if (EXTRA_DIR && fs.existsSync(EXTRA_DIR)) {
  const known = new Set(VIDEOS.map((v) => path.basename(v.file)));
  for (const name of fs.readdirSync(EXTRA_DIR).sort()) {
    if (!/\.(mp4|webm)$/i.test(name) || known.has(name)) continue;
    VIDEOS.push({ id: name.replace(/\.(mp4|webm)$/i, ''), file: path.join(EXTRA_DIR, name), angle: 'corpus extra (see docs/CORPUS.md)' });
  }
}
const results = { startedAt: new Date().toISOString(), base: BASE, cases: [], consoleErrors: [], pageErrors: [] };

fs.mkdirSync(path.join(OUT, 'screenshots'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'exports'), { recursive: true });
// --run-all-compositor-stages-before-draw is required for
// requestVideoFrameCallback to fire continuously in headless Chrome
// (the L1 playback-capture pipeline depends on presented frames).
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-gl=swiftshader', '--run-all-compositor-stages-before-draw'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true });
const page = await context.newPage();
page.on('console', (msg) => { if (msg.type() === 'error') results.consoleErrors.push(msg.text().slice(0, 300)); });
page.on('pageerror', (err) => results.pageErrors.push(String(err).slice(0, 300)));

async function shot(name) {
  const file = path.join(OUT, 'screenshots', `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  console.log('  screenshot', file);
  return file;
}

// ── Baseline UI smoke ──────────────────────────────────────────────────
console.log('== baseline UI smoke ==');
await page.goto(BASE, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(4000);
await shot('01-initial-3d');
results.baseline = {
  title: await page.title(),
  launchVisible: await page.locator('#header-btn-launch-shot').count(),
};
// LAUNCH a simulated shot, then open Local Coach and analyze.
await page.click('#header-btn-launch-shot');
await page.waitForTimeout(1500);
await shot('02-after-launch');
await page.click('#subtab-ai');
await page.waitForTimeout(600);
await page.click('#btn-trigger-coach-analysis');
await page.waitForTimeout(800);
const coachText = await page.locator('#local-coach-section').innerText().catch(() => '');
results.baseline.coachHasStrengths = /key delivery strengths/i.test(coachText);
await shot('03-local-coach');
console.log('baseline', JSON.stringify(results.baseline));

// L2 sample swing: one-tap bundled sample should analyse end-to-end
// (preflight pass -> saved panel) with a reported tempo.
try {
  const sampleStart = Date.now();
  await page.locator('button:has-text("Live Camera AR")').first().click();
  await page.waitForSelector('#btn-try-sample', { timeout: 30000 });
  await page.click('#btn-try-sample');
  const savedForSample = page.locator('text=Pose analysis saved locally').first();
  await savedForSample.waitFor({ timeout: 180000 });
  const sampleText = await page.locator('body').innerText();
  const tempoMatch = sampleText.match(/Tempo estimate:\s*([0-9.]+)/);
  results.baseline.sample = {
    wallSec: Math.round((Date.now() - sampleStart) / 1000),
    tempoRatio: tempoMatch ? Number(tempoMatch[1]) : null,
    funnel: await page.evaluate(() => localStorage.getItem('swingsight.funnel.v1')),
  };
  console.log('sample', JSON.stringify(results.baseline.sample));
} catch (err) {
  results.baseline.sampleError = String(err).slice(0, 300);
  console.log('sample FAILED', results.baseline.sampleError);
}

// ── Per-video upload → analyze → persist → export → reopen ────────────
const videosToRun = process.env.ONLY_BASELINE ? [] : VIDEOS;
for (const video of videosToRun) {
  console.log(`\n== ${video.id} (${video.file}) ==`);
  const c = { id: video.id, file: path.basename(video.file), angle: video.angle, startedAt: new Date().toISOString() };
  const t0 = Date.now();
  try {
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2500);
    const input = page.locator('header input[type="file"]').first();
    c.headerInputFound = (await input.count()) > 0;
    await input.setInputFiles(video.file);
    // App auto-switches to webcam tab and auto-runs analysis for header uploads.
    // Wait for either the saved-analysis panel or an error banner.
    const saved = page.locator('text=Pose analysis saved locally').first();
    const errorBanner = page.locator('text=Unable to decode').first();
    const tooLong = page.locator('text=Use one swing between').first();
    const preflight = page.locator('#preflight-warning').first();
    await Promise.race([
      saved.waitFor({ timeout: 300000 }),
      errorBanner.waitFor({ timeout: 300000 }).catch(() => {}),
      tooLong.waitFor({ timeout: 300000 }).catch(() => {}),
      preflight.waitFor({ timeout: 300000 }).catch(() => {}),
      page.waitForTimeout(300000),
    ]).catch((e) => { c.waitError = String(e).slice(0, 200); });
    // L1 preflight: warned clips pause for the user's decision — record
    // the verdict, then proceed exactly as a user clicking Analyse anyway.
    if ((await preflight.count()) > 0 && (await preflight.isVisible().catch(() => false))) {
      c.preflightWarning = (await preflight.innerText().catch(() => '')).slice(0, 400);
      await page.click('#btn-preflight-proceed');
      await saved.waitFor({ timeout: 300000 }).catch((e) => { c.waitError = String(e).slice(0, 200); });
    } else {
      c.preflightWarning = null;
    }
    c.analysisWallSec = Math.round((Date.now() - t0) / 1000);
    c.savedPanelVisible = (await saved.count()) > 0 && await saved.isVisible().catch(() => false);
    const bodyText = await page.locator('body').innerText();
    const qm = bodyText.match(/Quality (\d+)\/100/);
    c.qualityScore = qm ? Number(qm[1]) : null;
    const tm = bodyText.match(/Tempo estimate:\s*([0-9.]+)/);
    c.tempoRatio = tm ? Number(tm[1]) : null;
    const sm = bodyText.match(/Spine angle estimate:\s*(-?[0-9.]+)/);
    c.spineAngle = sm ? Number(sm[1]) : null;
    const phaseMatches = [...bodyText.matchAll(/\b(P\d)\b/g)].map((m) => m[1]);
    c.phasesMentioned = [...new Set(phaseMatches)];
    const errM = bodyText.match(/(Unable to decode[^\n]*|Use one swing between[^\n]*|Pose was not found[^\n]*)/);
    c.errorSnippet = errM ? errM[1].slice(0, 200) : null;
    const qualMsgs = [...bodyText.matchAll(/• (Pose[^\n]*|Landmark[^\n]*|Swing phases[^\n]*|Pose coverage[^\n]*)/g)].map((m) => m[1]);
    c.qualityMessages = qualMsgs;
    await shot(`video-${video.id}-after-analysis`);
    console.log('  analysis', JSON.stringify(c));

    // Biomechanics tab (pose panel values)
    if (c.savedPanelVisible) {
      await page.click('#subtab-biomechanics').catch(() => {});
      await page.waitForTimeout(1200);
      await shot(`video-${video.id}-biomechanics`);
      const bioText = await page.locator('body').innerText();
      const bSpine = bioText.match(/Spine Angle\*\s*\n?\s*(-?[0-9.]+)°/);
      c.biomechanicsSpine = bSpine ? Number(bSpine[1]) : null;
      c.provenanceNoteVisible = /Provenance:/.test(bioText);

      // Session history: export JSON + CSV, then reopen
      await page.click('#subtab-history');
      await page.waitForTimeout(2000);
      await shot(`video-${video.id}-history`);
      const [csvDownload] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }).catch(() => null),
        page.click('#btn-export-sessions-csv'),
      ]);
      if (csvDownload) {
        const csvPath = path.join(OUT, 'exports', `${video.id}-sessions.csv`);
        await csvDownload.saveAs(csvPath);
        c.csvExport = fs.readFileSync(csvPath, 'utf8').split('\n').length + ' lines';
      }
      const [jsonDownload] = await Promise.all([
        page.waitForEvent('download', { timeout: 15000 }).catch(() => null),
        page.locator('button[id^="btn-export-"]:not(#btn-export-sessions-csv)').first().click(),
      ]);
      if (jsonDownload) {
        const jsonPath = path.join(OUT, 'exports', `${video.id}-session.json`);
        await jsonDownload.saveAs(jsonPath);
        const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
        c.jsonExport = {
          id: parsed.id?.slice(0, 8),
          poseFrames: parsed.analysis?.poseFrames?.length,
          phases: parsed.analysis?.phases?.length,
          tempoRatio: parsed.analysis?.metrics?.tempoRatio,
          spineAngleEstimate: parsed.analysis?.metrics?.spineAngleEstimate,
          qualityScore: parsed.analysis?.quality?.score,
        };
      }
      // Reopen first session card
      await page.locator('button[id^="btn-reopen-"]').first().click();
      await page.waitForTimeout(5000);
      c.reopenRestoredPanel = (await page.locator('text=Pose analysis saved locally').count()) > 0;
      await shot(`video-${video.id}-reopened`);
    }
  } catch (err) {
    c.fatal = String(err).slice(0, 400);
    console.log('  FATAL', c.fatal);
    await shot(`video-${video.id}-fatal`).catch(() => {});
  }
  c.finishedAt = new Date().toISOString();
  results.cases.push(c);
  fs.writeFileSync(path.join(OUT, 'results-partial.json'), JSON.stringify(results, null, 2));
}

results.finishedAt = new Date().toISOString();
fs.mkdirSync(path.join(OUT, 'screenshots'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2));
await browser.close();
console.log('\nDONE', JSON.stringify(results.cases.map((c) => ({ id: c.id, saved: c.savedPanelVisible, quality: c.qualityScore, tempo: c.tempoRatio, spine: c.spineAngle, wallSec: c.analysisWallSec, fatal: c.fatal }))));
