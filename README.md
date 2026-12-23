<div align="center">

# 🏌️ SwingSight Web

**3D Golf Swing Analyzer & Simulated Shot Tracer**

*Real-time aerodynamic ball flight simulation · Biomechanics telemetry · Local rule-based coaching*

[![Version](https://img.shields.io/badge/version-1.10.3%20(beta)-emerald?style=flat-square)]()
[![License](https://img.shields.io/badge/license-MIT-slate?style=flat-square)]()
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-blue?style=flat-square)]()

</div>

---

## What is SwingSight?

SwingSight is a browser-based web application that provides **3D shot tracing**, a **physics-based simulated ball flight engine**, and **local rule-based swing coaching** — all from a single browser tab. Your swing video is analysed on your device and never uploaded.

Designed for PGA instructors, golf simulators, and serious players who want actionable data-driven feedback on every swing.

### Key Features

| Feature | Description |
|---------|-------------|
| 🎯 **3D Shot Tracer** | Three.js rendered fairway with real-time ball flight, glowing tracer ribbon, 5 camera presets, and orbit controls |
| 🧮 **Physics Engine** | Aerodynamic 3D flight simulation with Magnus effect, dimpled-ball drag model, spin decay, and ground roll |
| 🏋️ **Biomechanics Dashboard** | Address spine angle, shoulder/hip turn, shaft lean, weight transfer, wrist hinge, and tempo ratio |
| 🎥 **Webcam Swing Recorder** | Record or upload swing video, MediaPipe pose detection, skeleton overlay, phase timeline |
| 🤖 **Local Coach** | Rule-based swing analysis with strengths/leaks/drills, and a caddy advisor with plays-like distance calculation — computed locally, no API key |
| 📊 **Telemetry Dashboard** | Smash factor, launch angle, backspin/sidespin, apex height, carry vs total, landing angle |
| 🎯 **Dispersion & Club Matrix** | Per-club average stats, lateral dispersion tracking, shot comparison overlay |
| 🔊 **Session History** | Persistent sessions in IndexedDB (analysis + source video), timestamped shot log, JSON/CSV export |
| 🎨 **5 Tracer Themes** | Tour Green, Neon Cyan, Championship Gold, Apex Red, Hyper Violet |
| ⚡ **6 Shot Presets** | PGA Tour Power Bomb, Piercing Draw, Power Fade, Tiger Stinger, 7-Iron Dart, Over-The-Top Fault |

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | React 19 + TypeScript 5.8 |
| 3D Rendering | Three.js (r185) |
| Styling | Tailwind CSS v4 |
| Animation | Motion (Framer Motion) |
| Coaching | Local rule-based engine (`src/utils/coachRules.ts`) — no network AI |
| Pose Detection | MediaPipe Tasks Vision |
| Server | Express static host + `/api/health` (app is otherwise fully client-side) |
| Testing | Vitest + React Testing Library |
| Build | Vite 6 + esbuild |

---

## Quick Start

### Prerequisites

- **Node.js** ≥ 18

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment

No API keys are required. Coaching is rule-based and runs locally in the browser. Optionally set `PORT` (default 3000) via `.env.local` (see `.env.example`).

### 3. Start Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### 4. Production Build & Start

```bash
npm run build
npm start
```

---

## Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server with HMR (uses `tsx server.ts`) |
| `npm run build` | Build frontend (Vite) and server (esbuild) to `dist/` |
| `npm start` | Run production server from `dist/server.cjs` |
| `npm run preview` | Preview production build locally |
| `npm run lint` | TypeScript type checking (`tsc --noEmit`) |
| `npm run test` | Run all unit tests (Vitest) |
| `npm run test:watch` | Run tests in watch mode |
| `npm run clean` | Remove build artifacts |

---

## Project Structure

```
SwingSight-Web/
├── public/                          # Static assets
├── src/
│   ├── App.tsx                      # Main application shell & state management
│   ├── main.tsx                     # React entry point
│   ├── types/
│   │   ├── golf.ts                  # ShotTelemetry, ClubSpec, TracerThemeConfig
│   │   └── swingAnalysis.ts         # Pose detection & swing phase types
│   ├── data/
│   │   └── golfClubs.ts             # 13 clubs, 5 themes, 6 shot presets
│   ├── components/
│   │   ├── tracer/                  # 3D tracer, 2D elevation, top-down, playback
│   │   ├── biomechanics/            # Kinematics, phase timeline, confidence labels
│   │   ├── telemetry/               # Telemetry dashboard with launch data
│   │   ├── coach/                   # Local rule-based coach & caddy (coachRules.ts)
│   │   ├── recorder/                # Webcam recorder, skeleton overlay
│   │   ├── dispersion/              # Club matrix & dispersion chart
│   │   └── session/                 # Session history panel
│   ├── hooks/
│   │   └── useVideoPoseAnalysis.ts  # MediaPipe pose analysis hook
│   ├── utils/
│   │   ├── physics.ts               # Aerodynamic ball flight simulation
│   │   ├── poseAnalysisUtils.ts     # Pose frame processing & phase detection
│   │   ├── swingSessionStore.ts     # IndexedDB persistence (sessions + videos)
│   │   └── uploadValidation.ts      # Video file validation
│   └── __tests__/                   # Integration tests
├── server.ts                        # Express static host + /api/health only
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## Architecture Overview

### Physics Engine (`physics.ts`)

The ball flight simulation uses **numerical integration** (Euler method) with:

- **Drag force** — Reynolds-number-dependent drag coefficient (Cd 0.20–0.45) modeling a dimpled golf ball in the transition regime
- **Magnus lift** — Lift coefficient from backspin creating the ball's curved trajectory
- **Lateral Magnus force** — Sidespin-driven draw/fade curvature using the D-Plane model
- **Spin decay** — Exponential decay of backspin and sidespin over flight time
- **Ground roll** — Club-category-dependent rollout multiplier (driver ~14%, wedge ~1.5%)
- **Calibration** — Launch/spin anchored per club to launch-monitor reference ranges at reference speed (sea level, 59°F, no wind); golden ranges pinned in `physics.test.ts`. Wind (speed + FROM direction) and temperature (air density) are applied in the integrator.
- **Spin-drag coupling** — Drag coefficient includes a spin-ratio term, bringing high-spin irons/wedges onto reference carry distances without shortening the driver

### 3D Rendering (`Fairway3DTracer.tsx`)

- **Scene**: 300×500 yard fairway with striped mow pattern, 7 yardage markers, 5 target greens with flagsticks, tee box
- **Tracer**: CatmullRom spline tube geometry with emissive glow, real-time progress-driven rendering
- **Camera system**: 5 presets (Broadcast, Tee Box, Side Elevation, Green Look-back, Top-Down) + mouse drag orbit
- **Secondary comparison**: Overlay a second shot's trajectory in a different theme color

### Coaching (local, rule-based)

- **Local Coach** (`src/utils/coachRules.ts`) — deterministic rule engine producing strengths/leaks/drills from telemetry, pose-enhanced when a video analysis is available. No network calls, no API keys.
- **Caddy Advisor** — Wind/elevation plays-like distance with club selection and aim offset, computed by the same local rules.

---

## Testing

The project includes **229 unit tests** across 16 test files (strict typecheck via `npm run lint`; verified locally with lint + tests + build + audit — see `PLAN.md` L0):

```bash
npm run test
```

| Test Suite | Tests | Coverage |
|------------|-------|----------|
| Physics Engine | 34 | Ball flight, launch-monitor golden ranges per club, wind/temperature effects, spin, hangTime safety |
| Upload Validation | 18 | File type, size, MIME validation |
| Pose Analysis | 45 | Phase detection (first-swing windowing, visible-wrist signal), metrics calculation (spine-from-vertical, P1 frame), edge cases |
| Capture Preflight | 11 | Framing fraction, image stats (luminance/blur), verdict tiers |
| Funnel + Capabilities | 7 | Local-only activation counters, browser capability assessment |
| Retention Utils | 14 | Before/After alignment + deltas, club trends, practice plan, share/report escaping, session import validation |
| Server API | 3 | Health check, JSON 404 for removed AI endpoints |
| Session Store | 8 | IndexedDB CRUD incl. stored video blobs |
| Skeleton Overlay | 15 | Canvas rendering, pose data display |
| Phase Timeline | 19 | Timeline rendering, navigation, progress |
| Confidence Labels | 10 | Metric display, quality indicators |
| Session History | 19 | Shot listing, deletion, empty states |
| Local Coach Rules | 10 | Rule-based analysis, pose-enhanced leaks, caddy plays-like |
| Session Export | 4 | JSON round-trip, CSV escaping, null metrics |

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/health` | Health check (service info) |

All analysis/coaching is client-side; there are no AI backend endpoints.

---

## Browser Support

- Chrome 90+ (recommended for MediaPipe pose detection)
- Firefox 90+
- Safari 15+
- Edge 90+

> **Note**: The webcam swing recorder requires browser camera access. MediaPipe pose analysis works best in Chromium-based browsers.

---

## License

MIT

---

<div align="center">

*Built with ❤️ for the golf community*

</div>
