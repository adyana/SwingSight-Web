# SwingSight-Web — Real-Video Validation Report

**Date:** 2026-12-15 · **Build:** `swingsight-web` 0.1.0 (post fix-program working tree)
**Twin document:** [USER_MANUAL.md](../USER_MANUAL.md) (user-facing behaviour described there; this file is the technical evidence record)
**DOCX twins (with embedded screenshots):** `docs/SwingSight-Web_Validation_Report_2026-12-15.docx` (this report) and `docs/SwingSight-Web_User_Manual.docx` — regenerate with `python3 scripts/build-docx-docs.py`. Screenshots in this revision were re-captured after the SwingSight rebrand (header/title), with identical validation results.

## What was tested

The production build (`npm run build`, served by `node dist/server.cjs` on
`http://localhost:3107`) was driven in a real Chrome browser via Playwright
(`scripts/validate-videos.mjs`). For each downloaded swing video the harness:

1. Uploads the file through the header **Upload Swing** button (auto-analysis path)
2. Waits for MediaPipe pose analysis (15 fps sampling, CPU delegate, pinned wasm 1.0.1)
3. Reads quality score, phase list, tempo/spine metrics from the UI
4. Opens Biomechanics (pose panel + provenance note) and Session History
5. Downloads the session **JSON** and all-sessions **CSV** exports and parses them
6. Clicks **Reopen** and verifies the restored panel (video + skeleton + phases)
7. Records console/page errors throughout

Baseline UI smoke (initial 3D view, LAUNCH, Local Coach analysis) ran first.

## Test videos (public, CC-licensed, Wikimedia Commons)

| ID | Source (Commons title) | License | File tested | Duration | Framing |
|----|------------------------|---------|-------------|----------|---------|
| `suvichaya` | *Suvichaya Vinijchaitham Golf Swing Slow Mo 2026* (Hut2) | CC0 | `suvichaya-trim.mp4` — trimmed 30–44 s segment, re-encoded 720×1280 H.264 | 14.0 s | Portrait, golfer large in frame (driver) |
| `kanagawa` | *Golf swing practice – Kanagawa – slow motion – 2023 June 13* (Nesnad) | CC BY 4.0 | `kanagawa.webm` (as downloaded, 1920×1080 VP9) | 13.8 s | Elevated rear view, golfer ~25% of frame height |
| `man-practice` | *Manpracticinggolfswing-slowmotion-2021-3-24* (Nesnad) | CC BY 4.0 | `man-practice.webm` (as downloaded, 464×538 VP8) | 17.1 s | Wide shot, golfer ~15% of frame height |

Reproduction: download from the Commons file pages, trim Suvichaya with
`ffmpeg -ss 30 -i suvichaya.webm -t 14 -vf scale=-2:1280 -c:v libx264 -movflags +faststart suvichaya-trim.mp4`,
then `VIDEO_DIR=<dir> node scripts/validate-videos.mjs`.

## Results (final run, after fixes below)

| Video | Sampled → detected frames | Quality | Phases | Tempo | Spine | Analysis wall time | Export + Reopen |
|-------|---------------------------|---------|--------|-------|-------|--------------------|-----------------|
| suvichaya | 211 → 211 (100%) | 95/100 | P1–P8 detected | — (rejected, see D2) | 0.0° | ~59 s | ✅ JSON (211 frames) + CSV, reopen ✅ |
| kanagawa | 208 → 208 (100%) | 94/100 | P1–P8 detected | — (rejected, see D2) | 3.2° | ~62 s | ✅ JSON (208 frames) + CSV, reopen ✅ |
| man-practice | 257 → 168 (65%) | 69/100 (capped) | P1–P8 detected* | — (rejected) | — (rejected) | ~41 s | ✅ JSON (168 frames) + CSV, reopen ✅ |

\* Phase *timings* on man-practice come from sparse detections; the quality
message ("Pose was not found in enough sampled frames…") is shown and the
implausible metrics are nulled (D2/D3). Console/page errors: **none**
(only benign MediaPipe XNNPACK INFO lines). Baseline smoke: 3D tracer renders,
LAUNCH plays, Local Coach produces strengths/leaks/drills locally.

## Defects found by this validation — and fixed before commit

| # | Defect (evidence) | Fix |
|---|-------------------|-----|
| D1 | **Uploaded video invisible**: simulated canvas backdrop drawn opaquely over the user's video (screenshots showed fake scene + floating skeleton, no swing footage) | Backdrop now drawn only when no uploaded video exists (`WebcamSwingRecorder`) |
| D2 | **Garbage tempo displayed**: 0.55:1 and 0.63:1 on the two good videos, **522.33:1** on man-practice | Tempo plausibility gate in `calculateMetrics`: only 1.2–6.0 reported, else `null` (shows —). Slow-motion preserves the ratio, so real tempos pass; inverted phase locks don't |
| D3 | **Garbage spine displayed**: 79.4° on man-practice | Spine plausibility gate: tilt >55° from vertical → `null` |
| D4 | **Quality 75/100 despite missing pose in ~35% of frames** | `computeQualityScore` caps: coverage <70% → ≤69, <50% → ≤49 |
| D5 | Phases/metrics fabricated from a handful of usable frames | `detectPhases` requires ≥6 usable frames; `calculateMetrics` requires ≥4 detected frames |

All fixes covered by new unit tests (`poseAnalysisUtils.test.ts` sanity-gate suite).

## Known limitations (honest residuals, not fixed here)

- **Phase heuristic fragility**: P4 (top) = highest wrist point over the whole
  clip can lock onto the finish pose or a second swing — this is why both good
  videos' tempos were rejected as implausible. Mitigations available today:
  trim to exactly one swing (the trim sliders), then correct phases manually
  in the Phase Timeline (metrics recalculate on edit/reset). A windowed
  first-swing phase model is future work.
- **Spine from rear/elevated views under-reads**: kanagawa's 3.2° reflects
  tilt toward the camera axis, invisible in 2D projection. Side (DTL) views
  give the meaningful spine estimate (documented in the manual).
- **Portrait preview cropping**: portrait videos are centre-cropped by the
  viewfinder's `object-cover` (head/feet may crop in *display*). Analysis
  itself uses full frames internally, so metrics are unaffected.
- **Analysis latency**: ~40–60 s per 14–17 s clip on CPU (sequential seek +
  detect at 15 fps). Acceptable for a local prototype; a Web Worker is the
  obvious next step.
- **Skeleton ≠ segmented golfer**: overlay draws only the modelled bones
  (MediaPipe lite model); on the tiny-subject clip it tracks intermittently —
  which is precisely what the quality score now communicates.

## Evidence

Screenshots (scaled, in `validation-assets/`): initial 3D view, Local Coach
results, suvichaya analysis with real footage + skeleton overlay,
man-practice sparse-detection case, reopened session.

![Initial 3D tracer](validation-assets/01-initial-3d.jpg)
![Local Coach analysis](validation-assets/03-local-coach.jpg)
![Suvichaya: real video + skeleton overlay after fix D1](validation-assets/video-suvichaya-after-analysis.jpg)
![Man-practice: sparse detection, metrics nulled](validation-assets/video-man-practice-after-analysis.jpg)
![Reopened session restores video + analysis](validation-assets/video-suvichaya-reopened.jpg)
