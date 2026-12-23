# Changelog

All notable changes to **SwingSight Web** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.10.3 (beta)] - 2026-12-23

Beta iteration from real-video validation of four new swing clips
(`validation-videos/2026-12-20/`, gitignored media; findings in local notes).

### Added

- Analysis now estimates a simulated flight (club reference speed scaled by
  plausibility-gated backswing/downswing tempo blend) and shows it in the
  tracer with an explicit provenance pill; a cleared "no shot" state blanks
  all flight metrics on load and on NEW SESSION.
- Post-impact ball tracking by frame differencing (solid orange tracked
  segment, dashed simulated extension, on-canvas legend) and a violet
  hand-path trail; ball anchor chain: detected → manual impact-spot click →
  shaft-extrapolated estimate → feet estimate.
- Imperial/metric measurement system toggle (yds/mph/°F ⇄ m/km/h/°C)
  across all displays and slider inputs; values persist.
- Dark/light site theme toggle (persisted).

### Fixed

- Pose phases: P1 is takeaway initiation (no more address-hold-inflated
  backswings); P7 impact no longer collapses onto P5/P8.
- Quality score capped by framing fraction; `10000%`/`7990%` formatting bug.
- NEW SESSION now fully resets analysis, video, anchor and metrics.
- Version display unified on `package.json` (header shows `v1.10.3 (beta)`).

### Changed

- Default environment is now Sentul/Bogor average: wind 5 mph (8 km/h) from
  NW, temperature 87°F (31°C) — both remain live physics parameters
  (relative wind + temperature-derived air density).
- Larger responsive type scale; header wraps on portrait phones.

### Known limitations

- Flight numbers are always simulated; pose video cannot measure
  clubhead/ball speed, spin or carry. True ball tracking is limited to the
  few frames the ball is visible at 30fps; the remainder is simulation.
- Playback frame capture is not perfectly deterministic run-to-run.

---

## [1.0.0] - 2026-12-16

L4 build prep: version unified to 1.0.0 (package, lockfile, header UI,
README badge), immutable cache headers for hashed assets, deployment
runbook (`docs/DEPLOYMENT.md`), `v1.0.0` tag, and the Web repo made
public. Deployment to the owner's small webserver, cohort, and real
privacy contact remain pending (see PLAN L4 status). Headed timing
spot-check: 14s clip upload→saved 33s on the dev Mac — the <15s wall
criterion is not met on measured hardware and is carried into beta.

### L0 stabilization (2026-12-16)

- Merged `fix/web-first-calibration-validation` into `main` after local
  verification (`npm ci`, lint, 179 tests, production build, audit).
- Verification is local-only per owner decision: the GitHub Actions
  workflow added in 0.1.0 is removed, superseding the "CI" line below.
  Deployment target is the owner's small webserver; the build/deploy
  runbook will be written there once the launch works are done (PLAN L4).
- Copy honesty pass: AI-powered/professional claims replaced with
  local rule-based coaching, and delivery sliders are now labelled as
  values entered by the user driving a simulated (estimated) flight.
  Manual ranges corrected to the UI values; DOCX twin regenerated.
- Added draft `PRIVACY.md` (local-only data handling; placeholder
  contact `privacy@swingsight.example` — replace before public launch).
- Version unification to `1.0.0` everywhere happens at build time;
  until then `package.json` (0.1.0) and the README badge (1.0.0)
  knowingly differ. Audit currently reports 0 high/critical and
  1 moderate transitive (`semver` ReDoS) — fix rides the build update.

### L1 detector v1: first-swing windowing (2026-12-16)

- Phase detection now windows the first complete swing instead of taking
  the global wrist-Y minimum over the whole clip, which locked the top
  onto a previous swing's finish or a later swing. Impact/finish search
  is bounded to that swing; legacy behaviour is the fallback when no
  swing pattern is found. Original tempo gate unchanged.
- Real-video re-run (same 3 clips as 2026-12-15): Suvichaya tempo 2.56
  and man-practice 1.49 now reported (both previously gated `—`);
  Kanagawa remains correctly gated on its weak elevated-rear wrist-Y
  signal. Analysis wall time unchanged (39–76 s) pending the Worker item.
- Manual updated (first-swing behaviour + tips) and DOCX twin regenerated.

### L1 completion: preflight, playback capture, corpus (2026-12-16)

- **Capture preflight** before full analysis: framing fraction, darkness
  and blur checks from a ~10-frame sample; good clips proceed directly,
  warned clips pause with an Analyse-anyway override. Webcam gets a
  static framing-guide overlay.
- **Playback-capture pipeline** replaces per-frame seeking (profiling:
  seeks were 65–70% of wall time): `requestVideoFrameCallback` capture at
  1.25–2.5× with VIDEO-mode detection, seek loop as fallback. A Worker
  IMAGE-mode prototype measured slower and was removed. Harness wall
  (headless, incl. page load/preflight) fell to a 24s median.
- **Detector robustness from corpus evidence:** phase signal now uses the
  best-visible wrist (far-wrist occlusion discarded every frame on several
  clips), and impact search starts at transition instead of the top frame
  (downswing-0 locks). Tempo now reported on 6/7 corpus clips (86%).
- **Slow-motion labelling:** Normal/120/240 fps Footage toggle stored on
  the session (`sourceFps`) and shown in the analysis panel.
- **Corpus:** 3 Commons anchors + 4 Pexels clips, manifest in
  `docs/CORPUS.md`, fetch script `scripts/fetch-corpus.mjs`; harness
  gained extra-dir corpus mode and preflight handling. Full evidence in
  `docs/VALIDATION-L1-2026-12-16.md` (+ DOCX twin). Wall-time <15s gate
  remains provisional pending real-device measurement at L4 (see report).

### L2 activation: sample swing, first-run card, capability banner (2026-12-16)

- Bundled sample swing (`public/sample-swing.mp4`, Kampus Production via
  Pexels, credited in-app) with one-tap loading through the normal upload
  ingestion path; first-run card (sample → review phases → coach) in the
  recorder empty state. The same asset and flow are intended for Android A7.
- Drag-and-drop video upload anywhere on the recorder panel.
- Browser capability probe (WebAssembly/WebGL/camera/IndexedDB) with a
  dismissible soft-warning banner; no hard gates.
- Local-only activation funnel counters (localStorage): sample/upload
  started, analysis completed/gated, preflight warned. No network events.
- PWA install/offline deferred by decision (stability over pre-launch
  surface); revisit in L3/L4.

### L3 retention: Before/After, progress, practice plan, sharing (2026-12-16)

- **Before/After compare:** synced dual-video playback aligned by swing
  progress (P1→P8 span) with per-pane skeleton overlays, drift correction
  and a per-metric delta table, reusing the two-session selection.
- **Progress dashboard:** per-club tempo/quality trends with sparklines
  from stored sessions; new sessions record `clubShortName` (optional,
  backward-compatible — legacy sessions group as Unknown).
- **Practice plan:** coach drills rotated over a dated 7-day plan in the
  Local Coach, done-state persisted locally.
- **Sharing:** zero-dependency canvas PNG share card and a print-window
  PDF report (metrics, phases, quality notes, simulated-flight disclaimer).
- **Cross-device import:** validated session-JSON import (fresh id,
  analysis-only restore) plus local storage usage/quota display in
  Session History.

## [0.1.0] - 2026-12-15

### Web-first fix program (Android frozen; local-only data; local-rules coaching)

Decisions: freeze the Android app and fix Web first; calibrate physics to
launch-monitor reference ranges per club; replace network AI with a local
rule-based coach; keep data local (IndexedDB) with JSON/CSV export
(accounts/sync deferred, export shape is forward-compatible).

### Changed

- **Physics recalibration** (`physics.ts`): category launch model anchored to
  per-club reference deliveries, spin-loft-anchored backspin, calibrated drag
  (×1.15 base curve + spin-dependent drag term), lift 0.46·S^0.40, side-force
  coefficient 0.24→0.09. Golden launch-monitor reference ranges per club are
  pinned in tests (carry/launch/spin/apex/hang at sea level, 59°F, no wind).
  Previously irons/wedges over-carried by 25–45 yd.
- **Wind & temperature now functional**: wind speed + FROM-direction and air
  temperature (density) feed the integrator; new environment controls in the
  header area; zero-wind/59°F reproduces the reference case exactly.
- **Pose metrics corrected**: spine angle is now tilt-from-vertical (was a raw
  atan2 ≈ −94° for an upright golfer), shoulder tilt is a real angle in
  degrees, metrics are taken at the P1 phase frame (not `frames[0]`), and
  phase-reset recalculates metrics.
- **Sessions store their video** (IndexedDB v2): reopening a session restores
  video + skeleton playback; legacy sessions without video still restore
  analysis. Added per-session JSON export and all-sessions CSV export.
- **Local Coach replaces Gemini**: `coachRules.ts` rule engine (deterministic,
  pose-enhanced); server `/api/ai/*` endpoints and `@google/genai` removed;
  server is now static hosting + `/api/health`.
- **Code splitting**: Three.js tracer is lazy-loaded (no longer in first paint).
- **MediaPipe pinned**: wasm CDN version locked to the npm dependency (1.0.1).
- **Type safety**: `strict` + `noUnusedLocals/Parameters` enabled (0 errors),
  `@types/react(-dom)` added, 47 dead imports/props removed.
- **Security**: `npm audit` clean (0 vulnerabilities at release time).
- **CI**: GitHub Actions workflow (install, strict typecheck, tests, build,
  audit-on-high). *(Removed in L0 — verification is local-only; see
  Unreleased above.)*
- **Repo hygiene**: `bun.lock` and tracked `graphify-out/` removed (single
  lockfile); package renamed `swingsight-web`.
- **Honesty labelling**: biomechanics mannequin now carries a provenance note
  distinguishing measured pose values from reference-model values.
- **Rebrand to SwingSight**: page title, header, and footer no longer carry the
  template's "AERO-TRACER"/"Apex Tour Tracer" naming; twin DOCX documents with
  embedded screenshots added (`docs/SwingSight-Web_*.docx`, generated by
  `scripts/build-docx-docs.py`).
- **Real-video validation fixes** (see `docs/VALIDATION-2026-12-15.md`): uploaded
  video no longer hidden behind the simulated backdrop; tempo/spine plausibility
  gates null out garbage metrics (validation saw tempo 522.33 and spine 79°);
  quality score capped for sparse detection; phases/metrics require minimum
  usable frames. Harness committed at `scripts/validate-videos.mjs`.

---

## [1.0.0] - 2026-09-03

### 🎉 Initial Production Release

This is the first stable release of SwingSight Web — a full-stack 3D golf swing analyzer and shot tracer built for production deployment.

---

### ⚡ Physics & Simulation Engine

- **Aerodynamic 3D ball flight simulation** using Euler-method numerical integration
- Reynolds-number-dependent drag coefficient (Cd 0.20–0.45) for accurate dimpled golf ball aerodynamics
- Magnus effect lift from backspin with exponential spin decay over flight time
- Lateral Magnus force for sidespin-driven draw/fade curvature (D-Plane model)
- Club-category-dependent ground roll simulation (driver ~14%, iron ~6%, wedge ~1.5%)
- Launch angle, dynamic loft, and spin rate calculated from club specs and delivery inputs
- Shot shape classification: Straight, Draw, Fade, Hook, Slice, Push, Pull
- Safety guard for `hangTime` to prevent division-by-zero in edge cases

### 🎯 3D Shot Tracer (Three.js)

- Full 300×500 yard fairway scene with striped mow pattern, tee box, and 5 target greens
- Real-time glowing tracer ribbon using CatmullRom spline tube geometry
- 7 yardage marker signs with poles (50–350 yards)
- Animated apex marker (rotating diamond + dashed line) and landing target ring
- **5 Camera Presets**: Broadcast follow-cam, Tee Box, Side Elevation, Green Look-back, Top-Down
- Mouse drag orbit controls for free camera movement
- Fullscreen mode with responsive viewport handling
- Proper Three.js resource cleanup on unmount (scene traversal, geometry/material disposal)

### 📊 Telemetry Dashboard

- 18+ launch and flight metrics displayed in a professional dark-mode grid
- Smash factor, ball speed, launch angle, dynamic loft, face-to-path ratio
- Backspin, sidespin, and total spin rate
- Carry distance, total distance, apex height, hang time, landing angle
- Lateral deviation with left/right indicator
- Trajectory point visualization with progress scrubbing

### 🏋️ Swing Biomechanics

- Biomechanics telemetry: address spine angle, shoulder turn, hip turn (top & impact)
- Shaft lean, weight transfer %, wrist hinge angle
- Tempo ratio with backswing/downswing time breakdown
- Phase timeline with 6 key swing phases (P1–P8)
- Metric confidence labels with quality scoring from pose analysis
- Visual gauges for Tour vs amateur benchmarking

### 🎥 Webcam Swing Recorder

- Record swing video via browser camera (MediaRecorder API)
- Upload existing video files with validation (type, size, format)
- MediaPipe Tasks Vision pose detection for 33-point body landmark tracking
- Real-time skeleton overlay rendered on canvas
- 4-phase swing detection: Address (P1), Backswing Top (P4), Impact (P8), Follow-Through
- Progress indicator during analysis with cancel support

### 🤖 Gemini AI Pro Coach

- **Swing Analysis Mode**: AI-powered shot review with strengths, leaks, biomechanics feedback, drill recommendations, and PGA Tour comparison
- **Caddy Advisor Mode**: Plays-like distance calculation with wind, elevation, temperature, and altitude adjustments
- Club selection recommendation with trajectory style and aim offset
- Strategy note with detailed course management advice
- Graceful fallback to local PGA-calibrated engine when Gemini API is unavailable
- HTTP response validation with structured error handling

### 🎯 Dispersion & Club Matrix

- Per-club aggregated statistics from shot history (carry, total, ball speed, launch, spin)
- Lateral dispersion calculation (2× standard deviation)
- Club matrix grid comparing all 15 clubs
- Shot comparison mode for overlaying two historical shots
- Default tour-calibrated expectations when no shots exist for a club

### 🔊 Session History

- Persistent shot history stored in localStorage
- Timestamped shot log with club name, curve type, distances
- Clear history functionality with confirmation
- Empty state with instructional messaging

### 🎨 Themes & Presets

- **5 Tracer Color Themes**: Tour Green, Neon Cyan, Championship Gold, Apex Red, Hyper Violet
- **6 Shot Presets**: PGA Tour Power Bomb, Piercing Draw, Power Fade, Tiger Woods Low Stinger, Tour 7-Iron Pin Hunter, Over-The-Top Slice (Fault)
- **15 Golf Clubs**: Driver, 3-Wood, 5-Wood, 4–9 Iron, PW, GW, SW, LW

### 🖥️ Infrastructure

- Express.js server with Vite dev middleware (HMR support)
- Gemini API proxy endpoints with request payload validation
- esbuild production server bundling
- Responsive layout with Tailwind CSS v4
- Motion (Framer Motion) UI animations

### ✅ Quality & Testing

- **144 unit tests** across 9 test files — all passing
- TypeScript strict mode — zero compile errors
- Vitest test runner with jsdom environment
- React Testing Library for component tests
- Server integration tests with supertest
- Production build verified clean

---

### 🐛 Bug Fixes (v1.0.0)

- **Three.js memory leak**: Fixed incomplete cleanup in `Fairway3DTracer` — scene traversal now properly disposes all geometries, materials, lines, and lights on unmount
- **Secondary ribbon material leak**: Added missing `material.dispose()` call for comparison shot ribbon cleanup
- **HTTP response validation**: Added `response.ok` checks in `GeminiAiCoach` fetch calls to prevent silent failures on 4xx/5xx server errors
- **Division-by-zero guard**: Added `hangTime` safety fallback in physics engine to prevent `Infinity` progress step in the playback animation ticker
