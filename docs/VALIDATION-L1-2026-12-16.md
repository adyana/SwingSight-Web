# SwingSight Web — L1 Reliability Validation Report

**Date:** 2026-12-16 · **Scope:** PLAN L1 items (detector v1 already recorded
2026-12-16 in PLAN.md; this report covers preflight, performance pipeline,
slow-mo labelling, and the grown corpus) · **Companion:** `docs/CORPUS.md`,
`docs/VALIDATION-2026-12-15.md` (anchor baseline) · **DOCX twin:**
`docs/SwingSight-Web_Validation_Report_L1_2026-12-16.docx`
(regenerate: `python3 scripts/build-docx-docs.py`)

## Profiling spike (decision D1 evidence)

Instrumented seek-vs-detect split on the legacy seek loop (headless Chrome,
SwiftShader, CPU delegate):

| Clip | Frames | Seek total | Detect total | Seek/frame | Detect/frame |
|---|---|---|---|---|---|
| suvichaya-trim (14s) | 211 | 51.3s | 18.9s | 243ms | 90ms |
| kanagawa (13.8s) | 209 | 39.2s | 23.2s | 188ms | 111ms |

Seeking was ~65–70% of wall time. A Worker alone preserves total CPU work and
cannot fix seeks. An IMAGE-mode Worker pipeline was prototyped and measured
worse: full-frame inference every frame (no VIDEO tracking ROI), ~450ms/frame
in harness conditions, and low far-wrist visibility — rejected (code removed,
never committed).

## What shipped in L1 close-out

1. **Playback capture** (`useVideoPoseAnalysis`): plays the trimmed range at
   1.25–2.5× and detects on presented frames via `requestVideoFrameCallback`
   in VIDEO mode (tracking ROI preserved), throttled to the 15fps grid with
   actual presented mediaTime timestamps. Seek loop retained as fallback when
   rVFC is unavailable or capture captures nothing. Headless validation needs
   `--run-all-compositor-stages-before-draw` for rVFC to fire (harness flag,
   documented in `scripts/validate-videos.mjs`); headed browsers paint normally.
2. **Visible-wrist phase signal**: `detectPhases` now requires hips + at least
   one wrist visible, and averages only visible wrists. Corpus evidence:
   far-wrist median visibility 0.13–0.31 on several DTL clips vs 0.72–0.91
   near wrist; requiring both discarded every frame.
3. **Impact after transition**: impact search starts at the transition frame
   (wrists descending), preventing impact locking onto the top frame itself
   (downswing 0 on two corpus clips before the fix).
4. **Capture preflight**: ~10-frame IMAGE-mode sample before full analysis;
   median golfer-height fraction + luminance + Laplacian blur variance.
   Pass auto-proceeds; warn/strong-warn pauses with an “Analyse anyway”
   override. Webcam gets a static framing-guide overlay (live pose guide
   deferred, per decision D3).
5. **Slow-motion labelling**: user-set Normal/120/240 fps toggle, stored as
   optional `sourceFps` on the session, shown in the analysis panel.

## Corpus results (final pipeline, 2026-12-16)

Same harness/protocol as Dec 15 (`scripts/validate-videos.mjs`, system Chrome
headless, SwiftShader). Wall = harness-measured upload→saved-panel time
(includes page load, preflight pass and model init — not analysis-only).

| Clip | Preflight | Detection | Quality | Tempo (back/down) | Spine | Harness wall |
|---|---|---|---|---|---|---|
| suvichaya | pass | 100% | 94 | **4.28** (6.97/1.63s) | 1.5° | 29s |
| kanagawa | pass | 93.8% | 91 | **2.86** (5.64/1.97s) | 1.6° | 24s |
| man-practice | **strong-warn** ✓ | 70.3% | 78 | — (1.37/8.67s gated ✓) | — | 26s |
| px-man-14980434 | pass | 100% | 93 | **3.44** (2.17/0.63s) | 34.5° | 23s |
| px-man-6541842 | pass | 100% | 91 | **3.30** (1.32/0.40s) | — | 24s |
| px-senior | pass | 100% | 91 | **1.95** (1.23/0.63s) | 46.0° | 26s |
| px-young-cloudy | pass | 100% | 92 | **2.75** (1.10/0.40s) | 41.6° | 24s |

Baseline smoke ✅, all sessions saved/exported/reopened ✅, zero page errors ✅.

Anchor comparison (tempo): Dec 15 legacy seek detector reported **none** of
the three anchors (all gated garbage). Detector-v1 (seek + windowing) reported
suvichaya 2.56 and man-practice 1.49. Final playback pipeline reports
suvichaya 4.28, kanagawa 2.86, and gates man-practice (whose early spurious
top still produces a 1.37/8.67 split — correctly nulled, and preflight warns
before analysis on exactly this clip class).

## Exit-gate assessment (decision D6 definitions)

- **Tempo reported ≥80% of subject-found clips: MET** — 6/7 = 86%
  (subject-found = detectionRate ≥50%; all 7 qualify, man-practice is the
  sole null and is also the preflight strong-warn case).
- **Preflight flags small-subject class before analysis: MET** — man-practice
  strong-warned; all in-corpus good clips passed without friction.
- **Median analysis <15s for a ~14s clip: NOT VERIFIED in this environment.**
  Harness median wall is 24s (range 23–29s) in headless SwiftShader software
  rendering, including page load, preflight seeks, and dual model init.
  The seek bottleneck that dominated the old wall is eliminated (spike
  above), and headed hardware decode should sustain the 1.75× capture rate
  (≈8s capture window for a 14s clip), but the <15s figure is **provisional**
  until measured on a real laptop/GPU browser during L4 beta. Carried as a
  known risk, not a silent pass.
- **Full suite green: MET** — 196 tests (see CHANGELOG), lint and build pass.

## Known limitations (honest residuals)

- **Sampling density varies by machine speed.** At 1.75× playback, a slow
  detector advances mediaTime ~150–250ms between attempts, so phase timing
  resolution is coarser than the 15fps grid (headless run: 23–48 frames/clip).
  Tempo/spine therefore vary between runs (observed: suvichaya tempo
  2.35–4.28 across pipeline iterations; spine 1.1–45° across sampling
  variants). Treat absolute values as exploratory; faster hardware captures
  denser samples and should be more stable.
- **Spine at coarse P1 frames is jumpy.** Address frame selection from
  irregular samples can land mid-waggle; the 55° plausibility gate still
  applies, but expect variance (px-senior 46° is likely over-read).
- **Elevated-rear wrist-Y remains weak** (kanagawa backswing is a long
  slow-motion rehearsal; ratio plausible, absolute timings not meaningful).
- **Preflight IMAGE-mode sampling can miss a small golfer entirely**
  (man-practice verdict is “no golfer found” rather than a measured ~15% —
  correct direction, imprecise mechanism; framing estimate needs the
  relaxed per-point visibility used for height, detection itself is the
  limiting step at that size).
- **Corpus is 7 clips, not 10–20.** Commons golf-video inventory is three
  usable anchors (candidates inspected and rejected with reasons in
  `docs/CORPUS.md`); Pexels supplied four more. Further growth should come
  from the owned sample shoot planned in L2, not more scraping.
