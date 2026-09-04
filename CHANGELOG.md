# Changelog

All notable changes to **SwingSight Web** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
