# SwingSight-Web — Implementation Plan & Progress Tracker

> Product goal: browser-based golf swing-analysis prototype where users can either
> **upload a swing video** or **record a swing with the webcam**. Both sources feed the
> same pose-estimation, phase-detection, biomechanical-estimation, review,
> session-history, and Gemini coaching pipeline. Upload is the primary demo path.

Legend: ✅ Done · 🟡 Partial / in progress · ⬜ Not started

---

## 1. Establish the runnable baseline — ✅ Done

- [x] `npm run lint` (tsc --noEmit) passes
- [x] `npm run build` (vite + esbuild server) passes
- [x] `npm run dev` works (`tsx server.ts`)
- [x] Env mismatch fixed: `server.ts` loads `.env.local` then `.env`
- [x] Gemini endpoint fixed: sends club **name** (not object)
- [x] Tempo read from `biomechanics.tempoRatio` (with `??` fallback)
- [x] `PORT = Number(process.env.PORT ?? 3000)`
- [x] `GET /api/health` returns 200

## 2. Create one source-agnostic analysis contract — ✅ Done

- [x] `src/types/swingAnalysis.ts` — `VideoSource`, `SwingPerspective`, `PoseFrame`,
      `DetectedSwingPhase`, `SwingAnalysisMetrics`, `AnalysisQuality`,
      `SwingAnalysisResult`, `PersistedSwingSession`
- [x] `src/utils/poseAnalysisUtils.ts` — pure geometry/phase/metric helpers
- [x] Both upload and webcam produce the same `SwingAnalysisResult`

## 3. Build video upload and validation first — ✅ Done (integrated)

- [x] Upload flow inside `WebcamSwingRecorder.tsx` (file input, `accept` mp4/webm)
- [x] `src/utils/uploadValidation.ts` — 100 MB max, mp4/webm, mime checks
- [x] Local preview + trim range (`trimStartSec`/`trimEndSec`)
- [x] Object URL cleanup on replace/remove (`replaceUploadedVideo` + unmount effect)
- [x] Analyze Swing button wiring
- [ ] *(Optional deviation)* Plan named separate modules `VideoSourceSelector.tsx`,
      `VideoUploadPanel.tsx`, `VideoTrimPreview.tsx`, `VideoValidationMessage.tsx` —
      functionality was folded into `WebcamSwingRecorder.tsx` instead.

## 4. Refactor recording & uploads around a shared video processor — ✅ Done

- [x] `src/hooks/useVideoPoseAnalysis.ts` shared by both upload and webcam
- [x] Seek through window, sample at `SAMPLE_FPS` (15)
- [x] MediaPipe Pose Landmarker on each sampled frame
- [x] Progress, cancellation, confidence, result reporting
- [x] Browser-local analysis by default

## 5. Build skeleton overlay & pose visualization — ✅ Done

- [x] Live landmark skeleton overlay drawn on the playing video via `SkeletonOverlay.tsx`
- [x] POSE_CONNECTIONS-style joint/bone drawing on a canvas layered over the video
- [x] Phase-indexed skeleton playback (step-through synced to video `currentTime`)
- [x] Phase badge (P1/P4/P7/P8) with colour and confidence pill drawn in top-left corner
- [x] Toggle button "Skeleton" in alignment bar to show/hide overlay
- [x] Golf-relevant bones (shoulders, arms, spine, hips) drawn bright blue with glow;
      lower-body and face bones drawn dim/grey
- [x] `findClosestFrame` binary-search helper for frame-to-time mapping
- [x] Tests: 15 (7 `findClosestFrame` + 8 component rendering/behaviour)
- [x] Integrated into `WebcamSwingRecorder.tsx` (renders when `analysisResult` exists)
- [x] `BiomechanicsKinematics` static SVG skeleton unchanged (component-level detail view)

## 6. Detect phases, calculate metrics, support manual correction — ✅ Done

- [x] Phase detection (`detectPhases`): Address (P1) / **Takeaway (P2)** / Top (P4) /
      **Transition (P5)** / Impact (P7) / Finish (P8) — expanded from 4 to 6 key-points
- [x] Metric calculation (`calculateMetrics`): tempo, spine angle, shoulder tilt,
      center-shift proxy, head-movement proxy, etc.
- [x] Manual correction UI — `PhaseTimeline.tsx` (draggable markers, hover preview,
      reset-to-auto, video seek sync) integrated into `WebcamSwingRecorder.tsx`
- [x] Recalculate metrics on phase edit
- [x] Takeaway (P2) = first frame wrists rise ~25% of address→top range; Transition (P5) =
      first frame after top where wrists begin descending
- [x] P2/P5 colors + labels added to `PhaseTimeline.tsx`, `SkeletonOverlay.tsx`,
      and `BiomechanicsKinematics.tsx` (incl. static SVG skeleton poses + auto-play loop)
- [x] Per-metric confidence labels — `MetricConfidenceLabels.tsx`: source `Video-derived`,
      confidence `Good/Usable/Low` (derived from quality score), camera-angle relevance
      (with "suboptimal angle" warning), plain-language explanation per metric
- [x] `SwingPhaseId` extended to `'P1' | 'P2' | 'P4' | 'P5' | 'P7' | 'P8'`;
      `MetricConfidenceInfo` type added
- [x] Tests: 105 total across 6 suites (incl. new `MetricConfidenceLabels` 10-test suite)

## 7. Integrate analysis with biomechanics & AI coach — ✅ Done

- [x] `App.tsx` passes `latestSwingAnalysis` to `BiomechanicsKinematics` + `GeminiAiCoach`
- [x] Gemini receives source, camera angle, confidence, phase timings, derived metrics
- [x] Gemini instructed not to claim force-plate/TrackMan/clubhead/exact 3D precision
- [x] Tracer labelled **Simulated Flight** unless genuine launch data exists
- [x] Local PGA-coach fallback when Gemini unavailable

## 8. Persist uploaded/recorded analysis sessions locally — ✅ Done

- [x] `src/utils/swingSessionStore.ts` — IndexedDB store (`saveSwingSession`,
      `loadSwingSessions`, `deleteSwingSession`); saves metadata, pose frames,
      phases, metrics, quality
- [x] `saveSwingSession` called after each analysis completes
- [x] `loadSwingSessions` wired into UI via `SessionHistoryPanel`
- [x] Session cards to reopen / compare / delete prior analyses
      (`SessionHistoryPanel` — includes side-by-side `CompareView` for 2 sessions)
- [x] Delete function in `swingSessionStore.ts`
- [x] `SessionHistoryPanel` tests incl. compare flow (selection, side-by-side
      table, clear, replace-oldest) — 4 new tests

## 9. Test the end-to-end feature — ✅ Done

- [x] File validation & object URL cleanup tests (18) — `uploadValidation.test.ts`
- [x] Pose-derived geometry calculation tests (31) — `poseAnalysisUtils.test.ts`
- [x] Physics tests (12) — `physics.test.ts`
- [x] Manual phase correction / PhaseTimeline tests (19) — `PhaseTimeline.test.tsx`
- [x] Skeleton overlay tests (15) — `SkeletonOverlay.test.tsx` (findClosestFrame + component)
- [x] API input validation + fallback response structure tests (12) —
      `src/__tests__/server.test.ts` (supertest; 400 on bad payloads, structured
      fallback + success parsing for both Gemini endpoints)
- [x] Session persistence tests (IndexedDB) — `swingSessionStore.test.ts` (5 tests,
      incl. no-op guard when IndexedDB unavailable)
- [x] Server refactored for testability: validation helpers added, `app` exported,
      listener guarded to direct-run only — also fixes pre-existing production
      crash (`fileURLToPath(import.meta.url)` in the CJS bundle)
- [x] Manual browser verification pass (Playwright): app loads, 3D tracer renders,
      Telemetry / Biomechanics / Gemini AI / Session History tabs all render;
      Session History loads from IndexedDB. (Upload→analyze→webcam MediaPipe flow
      requires real video + camera and is covered by the component test suites.)

---

## Remaining work summary (next tasks)

| # | Task | Priority |
|---|------|----------|
| A | ~~**Skeleton overlay / pose visualization**~~ | ✅ Done |
| B | ~~**Session history UI** — reopen/compare/delete + wire `loadSwingSessions`, add delete (Task 8)~~ | ✅ Done |
| C | ~~**Remaining tests** — API validation, session persistence (Task 9)~~ | ✅ Done |
| D | ~~*(Refinement)* per-metric confidence labels + extra phases (Takeaway/Transition)~~ | ✅ Done |

> Note: `SessionHistoryPanel`'s compare feature (Task B) is self-contained within
> the panel; it does not alter `App.tsx`. The server (Task C) was refactored to
> export its Express app and add request validation, and a pre-existing production
> startup crash in the CJS bundle (`fileURLToPath(import.meta.url)`) was fixed.

## Scope boundaries (out of scope — do NOT claim)

- Ball speed, launch, spin, carry, or true ball flight
- Clubhead speed or club path
- Exact 3D torso/pelvis rotation
- Force-plate pressure distribution
- Medical or injury assessments

---

## Fix program — Web-first (2026-12-15)

Decisions: **Android frozen** (no changes; revisit after Web), **physics
calibrated to launch-monitor reference ranges per club**, **local-rules-only
coaching** (Gemini removed), **local-only data** (IndexedDB) with
**JSON/CSV export** now; accounts/sync deferred (export format is the
forward-compatible shape).

| # | Work item | Status |
|---|-----------|--------|
| F1 | Physics recalibration + per-club golden reference ranges (carry/launch/spin/apex/hang) | ✅ Done — irons/wedges previously over-carried 25–45 yd |
| F2 | Wind (speed + FROM direction) & temperature (density) in integrator + env controls UI | ✅ Done — zero-wind/59°F = reference case |
| F3 | Pose math: spine tilt-from-vertical, real shoulder-tilt degrees, P1-frame metrics, reset recalculates | ✅ Done + regression tests |
| F4 | Session video persistence (IndexedDB v2) + reopen restores video/skeleton | ✅ Done |
| F5 | Session export: per-session JSON + all-sessions CSV | ✅ Done |
| F6 | Local rule-based coach (`coachRules.ts`); Gemini endpoints/dependency removed; server = static + health | ✅ Done |
| F7 | Three.js lazy code-split; MediaPipe wasm pinned to npm version | ✅ Done |
| F8 | `strict` + `noUnusedLocals/Parameters` typecheck (0 errors); audit clean (0 vulns); CI workflow | ✅ Done |
| F9 | Biomechanics provenance labelling (measured vs reference model) | ✅ Done |
| F10 | Android: real pose pipeline (MediaPipe Tasks Android), physics convergence to F1 goldens, Room migrations, wrapper restore | ⏸ Frozen by decision — do after Web stabilizes |
| F11 | Accounts/sync | ⏸ Deferred — export (F5) is the interim data-portability story |
