<div align="center">

# 🏌️ SwingSight Web

**Professional 3D Golf Swing Analyzer & Shot Tracer**

*Real-time aerodynamic ball flight simulation · Biomechanics telemetry · AI-powered coaching*

[![Version](https://img.shields.io/badge/version-1.0.0-emerald?style=flat-square)]()
[![License](https://img.shields.io/badge/license-MIT-slate?style=flat-square)]()
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-blue?style=flat-square)]()

</div>

---

## What is SwingSight?

SwingSight is a full-stack web application that provides **broadcast-quality 3D shot tracing**, a **physics-based ball flight engine**, and **AI-powered swing coaching** — all from a single browser tab.

Designed for PGA instructors, golf simulators, and serious players who want actionable data-driven feedback on every swing.

### Key Features

| Feature | Description |
|---------|-------------|
| 🎯 **3D Shot Tracer** | Three.js rendered fairway with real-time ball flight, glowing tracer ribbon, 5 camera presets, and orbit controls |
| 🧮 **Physics Engine** | Aerodynamic 3D flight simulation with Magnus effect, dimpled-ball drag model, spin decay, and ground roll |
| 🏋️ **Biomechanics Dashboard** | Address spine angle, shoulder/hip turn, shaft lean, weight transfer, wrist hinge, and tempo ratio |
| 🎥 **Webcam Swing Recorder** | Record or upload swing video, MediaPipe pose detection, skeleton overlay, phase timeline |
| 🤖 **Gemini AI Coach** | Swing analysis with strengths/leaks/drills, and a caddy advisor with plays-like distance calculation |
| 📊 **Telemetry Dashboard** | Smash factor, launch angle, backspin/sidespin, apex height, carry vs total, landing angle |
| 🎯 **Dispersion & Club Matrix** | Per-club average stats, lateral dispersion tracking, shot comparison overlay |
| 🔊 **Session History** | Persistent session storage with localStorage, timestamped shot log |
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
| AI Backend | Google Gemini API (`@google/genai`) |
| Pose Detection | MediaPipe Tasks Vision |
| Server | Express.js + Vite |
| Testing | Vitest + React Testing Library |
| Build | Vite 6 + esbuild |

---

## Quick Start

### Prerequisites

- **Node.js** ≥ 18
- **Gemini API Key** (for AI features; optional for physics/3D only)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment

Create `.env.local` in the project root:

```env
GEMINI_API_KEY=your_gemini_api_key_here
PORT=3000
```

> The `GEMINI_API_KEY` is required for the AI Swing Analysis and Caddy Advisor features. The app works fully without it — AI calls gracefully fall back to a local PGA-calibrated engine.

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
│   │   └── golfClubs.ts             # 15 clubs, 5 themes, 6 shot presets
│   ├── components/
│   │   ├── tracer/                  # 3D tracer, 2D elevation, top-down, playback
│   │   ├── biomechanics/            # Kinematics, phase timeline, confidence labels
│   │   ├── telemetry/               # Telemetry dashboard with launch data
│   │   ├── ai/                      # Gemini AI coach & caddy advisor
│   │   ├── recorder/                # Webcam recorder, skeleton overlay
│   │   ├── dispersion/              # Club matrix & dispersion chart
│   │   └── session/                 # Session history panel
│   ├── hooks/
│   │   └── useVideoPoseAnalysis.ts  # MediaPipe pose analysis hook
│   ├── utils/
│   │   ├── physics.ts               # Aerodynamic ball flight simulation
│   │   ├── poseAnalysisUtils.ts     # Pose frame processing & phase detection
│   │   ├── swingSessionStore.ts     # localStorage persistence
│   │   └── uploadValidation.ts      # Video file validation
│   └── __tests__/                   # Integration tests
├── server.ts                        # Express server with Gemini API proxy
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

### 3D Rendering (`Fairway3DTracer.tsx`)

- **Scene**: 300×500 yard fairway with striped mow pattern, 7 yardage markers, 5 target greens with flagsticks, tee box
- **Tracer**: CatmullRom spline tube geometry with emissive glow, real-time progress-driven rendering
- **Camera system**: 5 presets (Broadcast, Tee Box, Side Elevation, Green Look-back, Top-Down) + mouse drag orbit
- **Secondary comparison**: Overlay a second shot's trajectory in a different theme color

### AI Integration

- **Gemini API** — Server-side proxy in `server.ts` with request validation, structured JSON output parsing, and graceful local fallback
- **Local PGA Coach** — Comprehensive fallback engine with pose-enhanced analysis, strengths/leaks classification, and drill recommendations
- **Caddy Advisor** — Wind/elevation/temperature-adjusted plays-like distance with club selection and aim offset

---

## Testing

The project includes **144 unit tests** across 9 test files:

```bash
npm run test
```

| Test Suite | Tests | Coverage |
|------------|-------|----------|
| Physics Engine | 15 | Ball flight, distances, spin, hangTime safety, lateral deviation |
| Upload Validation | 18 | File type, size, MIME validation |
| Pose Analysis | 31 | Phase detection, metrics calculation, edge cases |
| Server API | 12 | Health check, AI endpoints, fallbacks, validation |
| Session Store | 5 | localStorage CRUD operations |
| Skeleton Overlay | 15 | Canvas rendering, pose data display |
| Phase Timeline | 19 | Timeline rendering, navigation, progress |
| Confidence Labels | 10 | Metric display, quality indicators |
| Session History | 19 | Shot listing, deletion, empty states |

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/health` | Health check |
| `POST` | `/api/ai/analyze-swing` | Gemini-powered swing analysis with fallback |
| `POST` | `/api/ai/caddy-recommend` | Gemini-powered caddy recommendation with fallback |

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
