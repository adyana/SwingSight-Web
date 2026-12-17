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
| F10 | Android: real pose pipeline (MediaPipe Tasks Android), physics convergence to F1 goldens, Room migrations, wrapper restore | ✅ Done separately — Android thaw A0–A5 (`feat/android-thaw`); superseded by Launch program below |
| F11 | Accounts/sync | ⏸ Deferred — export (F5) is the interim data-portability story; revisit as L5 experiment |

---

## Launch program — Web public beta (2026-12-16)

Product-owner plan written in `SwingSight-Web` (this file) with the Android
companion at `SwingSight/docs/LAUNCH_ROADMAP.md` (phases A6–A10).
Positioning: *"Free swing check from your phone video in under a minute —
no signup, your video never leaves your device, and anything we can't
measure shows `—`, never a guess."* Core local-only analysis stays free;
accounts/sync and AI coaching are later opt-in experiments (L5), never
gates on the core loop. Non-goals (unchanged): launch-monitor claims
(ball/clubhead measurement from video), medical/injury assessment, iOS
native app.

Phase order is by outcome — reliability → activation → retention →
launch gate → monetisation experiments. A phase does not start its
user-facing work until the prior phase's exit gate is met.

### L0 — Stabilize & merge (main becomes the shippable truth)

Goal: `main` is the product; the fix branch is history.

> **Decisions (2026-12-16, owner):** no GitHub CI — verification is
> **local only** (`npm ci`, lint, tests, build, audit on the dev machine);
> `.github/workflows/ci.yml` is removed in L0 (Android's is removed in A7).
> Deployment target is the owner's small webserver; the build/deploy
> runbook is written **on that server once the works are done** (L4),
> not before. Version everywhere is **1.0.0**, unified during the build
> (package, lockfile, README badge — already 1.0.0 — CHANGELOG, tag);
> until then the `0.1.0`/`1.0.0` mismatch is a recorded known item.
> Privacy contact is a randomized placeholder for now
> (`privacy@swingsight.example` in `PRIVACY.md`) — replace with a real
> monitored contact before any public launch. Repos stay private until L4.

- [x] Merge `fix/web-first-calibration-validation` → `main` (local merge after local verification; pushed 2026-12-16, `main` fast-forwarded to `6764d28`); remove `.github/workflows/ci.yml`
- [x] Local verification from a clean tree: `npm ci && npm run lint && npm run test && npm run build` (+ `npm audit --audit-level=high`) all pass — this replaces any CI gate. Evidence 2026-12-16: lint pass, 179/179 tests (183 after L1 detector slice), build pass; audit has 0 high/critical and 1 moderate transitive (`semver` ReDoS, GHSA-rfgr-cjwv-66j6) — fix deferred to build-time update, not an L0 gate failure
- [x] Copy honesty pass: README "AI-powered" → local rule-based coach; delivery sliders renamed for the public ("entered by you → estimated flight, not measured"). Manual DOCX twin regenerated (`scripts/build-docx-docs.py`) and content-verified after the copy pass
- [x] Privacy page draft: `PRIVACY.md` (plain English: local-only storage, export/delete anytime, placeholder contact above)
- [x] Mark F10/F11 statuses above as superseded/deferred-by-L5 (done in this section)

**Exit gate:** local clean build passes (commands above); manual/README
spot-check finds no stale claims; `1.0.0` version unification + tag
`v1.0.0` happen at build time once the works are done (see L4 runbook).

### L1 — Core reliability (headline metrics must work)

Goal: a good phone video reliably yields phases + tempo, fast enough that
nobody abandons. Evidence: tempo gated to `—` on both good validation
clips and analysis took 41–62 s/clip (`docs/VALIDATION-2026-12-15.md`).

- [x] **Windowed first-swing phase detector (v1)** — replace global wrist-max P4 lock with a first-swing window in `detectPhases`: first prominent wrist rise (local wrist-Y minimum ≥35% of clip range above its preceding trough) defines address→top; impact/finish search is bounded to that swing (ends when followthrough lifts wrists ≥35% of range from their post-top low). No pattern → legacy fallback. Synthetic regression tests added (prev-finish-at-start, higher later swing, waggle, fallback). Real-video re-run 2026-12-16 (`scripts/validate-videos.mjs`, same 3 Commons clips/trim as Dec 15): Suvichaya tempo **2.56** (was gated `—`, garbage 0.55), man-practice tempo **1.49** (was gated `—`/522, still Q69-capped with sparse-detection message), Kanagawa tempo still gated `—` (correctly: backswing 0.2 s/downswing 8.47 s from the same spurious early wrist-Y jump the legacy detector also locked — elevated-rear wrist-Y is a weak signal; do not overfit thresholds to this one clip, tune against the grown corpus below). Caveat: Suvichaya P7 lands on the last sampled frame, so its impact lock is still suspect even though the ratio is plausible
- [x] **Capture preflight (upload + webcam guide)** — ~10-frame sample before full analysis: golfer framing (% of frame height, median bbox), darkness (mean luminance) and blur (Laplacian variance) warnings; pass auto-proceeds, warn/strong-warn pauses with an Analyse-anyway override (never a hard reject, decision D2). Webcam gets a static framing-guide overlay; live pose guide and auto perspective classification deferred (D3). Evidence: man-practice strong-warns pre-analysis; all in-corpus good clips pass
- [x] **Performance pipeline (supersedes the Worker item after profiling spike)** — spike showed seeks were 65–70% of wall time and a Worker-forced IMAGE-mode pipeline measured worse (full-frame inference, weak far-wrist visibility; prototyped, removed). Shipped instead: `requestVideoFrameCallback` playback capture at 1.25–2.5× with main-thread VIDEO-mode detection (tracking ROI preserved), seek loop retained as fallback. Harness wall fell from 42–95s to 23–29s/clip in headless SwiftShader (includes page load + preflight); see gate caveat below
- [x] **Slow-motion labelling (manual toggle, decision D4)** — Footage selector (Normal/120/240 fps) stored as optional `sourceFps` on the session and labelled in the analysis panel; no auto fps detection (browsers expose no file fps)
- [x] **Validation corpus grown 3 → 7 clips (deviation from 10–20 noted)** — 3 Commons anchors + 4 Pexels phone-style clips; Commons inventory beyond the anchors was inspected and rejected with reasons (archival cuts, news B-roll, close-ups). Manifest + fetch script: `docs/CORPUS.md`, `scripts/fetch-corpus.mjs` (videos gitignored, not redistributed). Further growth should come from the owned L2 sample shoot

**Exit gate:** tempo reported (not gated) on ≥80% of the corpus; median analysis
<15 s for a 14 s clip on a mid-range laptop; preflight flags the small-subject
case (man-practice class) before analysis; full test suite green.

> **Status 2026-12-16 (L1 close-out):** suite green (196 tests).
> Tempo reported on 6/7 corpus clips = 86% of subject-found (≥80% gate
> **met**; sole null is man-practice, the preflight-flagged class).
> Preflight gate **met**. Wall-time gate **provisional**: harness median
> 24s in headless SwiftShader including page load/preflight/model init —
> the seek bottleneck is eliminated, but <15s on a real mid-range laptop
> is unverified here and must be measured during L4 beta on real devices.
> Full evidence: `docs/VALIDATION-L1-2026-12-16.md` (+ DOCX twin).

### L2 — Activation & first-run (cold start → first result)

Goal: a stranger succeeds without instructions. No onboarding, sample
video, or share path exists today.

- [x] **Bundled sample swing** — decision (owner-delegated, criteria: stability/performance/portability): the corpus clip `px-man-6541842` (Kampus Production via Pexels, free licence, credited in-app) bundled at `public/sample-swing.mp4` (1.2MB, 720×1280, 8s normal-speed — reliably passes preflight and reports tempo, unlike the slow-mo anchors; same asset/trim ports to Android A7 unchanged). One tap in the first-run card loads it through the same ingestion path as a real upload
- [x] **3-step first-run** — non-modal first-run card in the recorder (no account, no blocking tour): try sample → review/correct phases → coach. Same copy/flow intended for Android A7
- [x] **Browser capability handling (soft policy)** — `capability.ts` probes WebAssembly/WebGL/camera/IndexedDB up front; missing items show a dismissible banner recommending Chromium/Edge, never a hard gate (pose analysis itself fails open per-feature)
- [x] **Drag-and-drop upload** — drop a video file anywhere on the recorder panel (ring highlight while dragging); same validation/auto-analyse path as the header upload. **PWA deferred** to L3+ by decision (service-worker risk > pre-launch value; sample/model assets are local/stable without it)

**Exit gate:** cold start → completed sample analysis in <60 s including model
load, measured on a mid-range laptop + one phone browser; activation funnel
(install / sample-or-upload started / analysis completed / gated) is
instrumented locally for the beta.

> **Status 2026-12-16 (L2 close-out):** harness sample check (baseline
> smoke in `scripts/validate-videos.mjs`): tab switch + sample fetch +
> preflight + analysis → saved panel in **22s** in headless Chrome,
> tempo 3.18 reported — <60s gate **met** under test conditions (real
> mid-range laptop expected faster; phone-browser measurement still
> outstanding and carried to L4 beta). Local funnel counters instrumented
> (`src/utils/funnel.ts`: sample/upload started, analysis completed/gated,
> preflight warned; verified in harness via localStorage readout).
> PWA stretch explicitly deferred, not failed.

### L3 — Retention (v1.1: the practice loop)

Goal: week-2 reasons to return. Today history is a log with table compare;
there is no progress view, plan, or share artifact.

- [x] **Before/After compare (hero feature)** — synced dual-video playback aligned by swing progress (P1→P8 span per clip, drift-corrected follower), skeleton overlay per pane, per-metric deltas (`src/utils/beforeAfter.ts`, `BeforeAfterCompare.tsx`); reuses the existing 2-session selection. Sessions without a stored video (legacy/imported) show a note and keep the delta table
- [x] **Progress dashboard** — per-club trends from stored sessions (tempo first→latest + delta, latest quality, tempo sparkline; `src/utils/progress.ts`). New sessions record `clubShortName` (optional field, backward-compatible); legacy sessions group as Unknown. Dispersion tightening is *not* included — sessions store no shot telemetry, so no honest dispersion series exists yet
- [x] **Practice plan** — coach drills rotated over a dated 7-day plan in the Local Coach with done-state persisted in localStorage (`src/utils/practicePlan.ts`); plan text points users to re-analyse + Before/After compare as the re-test loop. One-tap camera re-test framing deferred (no cross-tab action exists yet)
- [x] **Share card + PDF report** — zero-dependency canvas PNG share card (quality/tempo/spine/club, `src/utils/shareReport.ts`) and a print-window HTML report (browser Save-as-PDF) with phases, metrics, quality notes and the simulated-flight disclaimer. Escaping covered by tests
- [x] **Cross-device import + quota visibility** — Import JSON validates shape, assigns a fresh id, preserves createdAt/club (`src/utils/sessionImport.ts`); imported sessions restore analysis only (video not embedded in exports — documented in UI tooltip/manual). Local storage usage vs quota shown in Session History via `navigator.storage.estimate()`

**Exit gate:** a user can complete before → drill plan → after in-app with no
manual steps beyond filming; a shared artifact demonstrably opens the sample/demo flow.

> **Status 2026-12-16 (L3 close-out):** browser probe (system Chrome,
> headless) verified end-to-end: sample analysis → share-card PNG
> downloaded (638KB) → two uploads → progress dashboard renders →
> Before/After play button enabled and scrubber advances under playback
> (139/1000 after 4s) → practice plan shows 7 days and persists a tick →
> session export (340KB) re-imports as a new card (1→2). No page errors.
> The "shared artifact opens the sample/demo flow" half of the gate is
> **partially met**: the card is branded and downloadable, but it carries
> no link/QR back — a landing URL only exists at L4. Recorded openly
> rather than claimed.

### L4 — Public beta launch (a gate, not a feature phase)

Decisions status (updated 2026-12-17): privacy contact placeholder **kept for
now** (#3, replace before public); deployment target **identified** (#1):
AWS EC2 Ubuntu 20.04, 1.9Gi RAM/34G free, Apache2 + Docker present, sudo
available, subdomain `swingsight.ardhana.id` chosen, **upload-dist** deployment
chosen (no on-server build). Tailored steps in `docs/DEPLOYMENT.md`
("This server" section) — **executed 2026-12-17: live at
https://swingsight.ardhana.id** (Node 22 via nvm, systemd on 3107,
Apache vhost on 172.26.10.191, certbot TLS; verified HTTP/2 200).
Beta cohort **blank
for now** (#6). Version unification (#2) done, `v1.0.0` tagged. Repo
visibility (#4): Web repo **public since 2026-12-16**, site live since
2026-12-17 (owner-executed steps; no agent SSH access).
Android repo stays private until A9. MediaPipe self-hosting (#5)
deferred pending #1 bandwidth: measured cost is ~11MB runtime WASM
(+316KB JS) and a 5.8MB model file — self-hostable, but ~17–28MB of
committed binaries; CDN remains until the server's capacity is
confirmed. Next Android phase A6 is in prep
(`SwingSight/docs/PHASE_A6_DETECTOR_PARITY_PLAN.md`).

- [ ] Closed beta cohort (20–50 golfers/coaches) → fix top defects → open the beta link publicly (free, no signup) — *informal beta started 2026-12-17: owner-recruited friends testing the live site, feedback pending; formal cohort list (#6) still to be named*
- [x] Deployment to the owner's small webserver (no CI service): **deployed 2026-12-17 at https://swingsight.ardhana.id** — upload-dist bundle on EC2 Ubuntu 20.04, systemd (`swingsight-web`, Node 22 via nvm on 3107), Apache reverse-proxy vhost bound to `172.26.10.191`, Let's Encrypt via certbot (after installing `python3-certbot-apache`). Verified: internal `/api/health` ok, HTTP 200 via proxy, HTTPS HTTP/2 200 with correct cert. MediaPipe remains CDN-pinned for launch (self-host deferred, #5); error reporting opt-in not yet added
- [x] **Write the build/deploy runbook on the server once the works are done** — exact build commands, start/restart, log locations, rollback. Version bump to `1.0.0` everywhere is **done** (package/lockfile/badge/header UI/CHANGELOG heading, 2026-12-16). Runbook written in `docs/DEPLOYMENT.md` and executed 2026-12-17 (site live at https://swingsight.ardhana.id); tag `v1.0.0` pushed 2026-12-16
- [x] Support surface from the manual's troubleshooting section; known-limitations copy stays in-product (measured vs simulated)
- [x] Deployment runbook written (`docs/DEPLOYMENT.md`: build, systemd/nginx/Caddy examples, update/rollback, troubleshooting) — ready to execute/copy to the server once #1 details land; deployment itself pending #1 + access
- [x] Static cache hardening: hashed `/assets/*` immutable 1y, `index.html` no-cache (verified via curl headers)
- [x] Release tag `v1.0.0` + Web repo public (2026-12-16); Android remains private until A9

> **Wall-time gate update (2026-12-16, headed probe):** upload→saved for
> the 14s suvichaya clip was **33s** in headed Chrome on this Mac
> (preflight + playback capture included), and px-senior tempo varied to
> null this run (coarse-sampling variance). The <15s criterion is
> therefore **not met on any hardware measured so far** — carried into
> beta as a known risk to measure on cohort devices, not claimed. The
> runbook's release checklist records the same.

**Exit metrics (directional at beta n):** activation ≥60% of first visits
completing an analysis; tempo-gated <20% of analyses; median time-to-result
<15 s; crash-free sessions >99%; zero data-loss defects; D7 retention
measured and reviewed before any marketing spend.

### L5 — Post-launch experiments (one at a time, data decides)

Candidates, in expected-value order — pick **one** per cycle after L4 review:

1. Optional account + cloud sync (Google/Apple) behind the existing
   `PersistedSwingSession` shape; local-only remains the free default
2. Coach mode (roster, assign drills, comments) — B2B2C distribution
3. Optional LLM coach tier (explicit opt-in, metrics-only payload; local rules stay free)
4. Challenges/benchmarks — only with a real consented data pool; never faked percentiles

Billing (Stripe/subscription) is deliberately last and depends on L4
retention justifying it. Free tier stays: unlimited local analysis/history/export.

### Crosswalk to Android (`SwingSight/docs/LAUNCH_ROADMAP.md`)

| Outcome | Web | Android |
|---|---|---|
| Stabilize & merge | L0 | A7 (merge part) |
| Core reliability | L1 | A6 (detector parity + real devices) |
| Activation/first-run | L2 | A7 |
| Retention loop | L3 | A8 |
| Public launch | L4 (open beta) | A9 (Play closed → production) |
| Monetisation experiments | L5 | A10 |

### Open decisions for discussion (updated 2026-12-17)

Resolved during L0–L4: L1 order (detector first, then preflight/perf),
sample clip (bundled Pexels asset, portable to Android), PWA deferred,
beta telemetry local-only counters shipped. Still open:

1. **#1 Deployment facts** (owner): server OS/runtime, domain/TLS/proxy,
   bandwidth — blocks executing `docs/DEPLOYMENT.md` + the #5 self-host call.
2. **#3 Privacy contact**: replace the `privacy@swingsight.example`
   placeholder before any public launch push.
3. **#6 Beta cohort**: informal friends-and-family testing started
   2026-12-17 (awaiting feedback); formal 20–50 list + feedback channel
   still to be named.
4. **Wall-time gate**: re-measure <15s criterion on cohort devices (headless
   24s / headed 33s so far — not met); accept, tune sampling, or re-scope?
5. **Android A6 engine**: STREAM_MODE lite first (decided in prep), device
   matrix slots + SDK bootstrap go/no-go are the owner inputs needed.
