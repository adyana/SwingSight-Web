# SwingSight Web — User Manual

**Version 1.10.3 (beta)**

---

## Table of Contents

1. [Getting Started](#1-getting-started)
2. [The Main Interface](#2-the-main-interface)
3. [Shot Configuration Panel](#3-shot-configuration-panel)
4. [3D Shot Tracer](#4-3d-shot-tracer)
5. [2D Visualizations](#5-2d-visualizations)
6. [Playback Controls](#6-playback-controls)
7. [Telemetry Dashboard](#7-telemetry-dashboard)
8. [Swing Biomechanics](#8-swing-biomechanics)
9. [Dispersion & Club Matrix](#9-dispersion--club-matrix)
10. [Local Coach](#10-local-coach)
11. [Webcam Swing Recorder](#11-webcam-swing-recorder)
12. [Session History](#12-session-history)
13. [Troubleshooting](#13-troubleshooting)

---

## 1. Getting Started

### Launching the App

After installation, start the dev server:

```bash
npm run dev
```

Open **http://localhost:3000** in your browser. The app loads with a default Driver shot pre-configured.

![SwingSight Web — initial 3D tracer view](docs/validation-assets/01-initial-3d.jpg)

### Your First Shot

1. Select a club from the **Club Selector** dropdown (top-left)
2. Adjust the **Clubhead Speed** slider
3. Set **Attack Angle**, **Swing Path**, and **Face Angle** as desired
4. Click the **LAUNCH** button (or press any of the **Shot Preset** chips in the Telemetry tab)
5. Watch the 3D ball flight animate across the fairway

---

## 2. The Main Interface

The app is organized into three vertical sections:

| Section | Description |
|---------|-------------|
| **Top** | Shot configuration: club selection, delivery sliders, environmental conditions, theme, shot presets |
| **Middle** | Visualizations: 3D tracer, 2D elevation profile, top-down map — switchable via the main tabs (Tracer / Webcam) |
| **Bottom** | Data panels: Telemetry, Biomechanics, Dispersion, AI Coach, Session History — switchable via the sub-tabs |

### Navigation Tabs

- **Tracer View** (default): Shows the 3D shot tracer with 2D side-by-side charts
- **Webcam View**: Opens the webcam swing recorder with video capture and pose analysis

### Sub-tabs (Bottom Panel)

- **Telemetry & Aerodynamics**: Launch data and flight metrics
- **Swing Biomechanics**: Body movement analysis and tempo
- **Dispersion & Matrix**: Club-by-club statistics and shot comparison
- **Local Coach**: rule-based swing analysis and caddy advisor (runs locally, no API key)
- **Session History**: All shots in the current session

---

## 3. Shot Configuration Panel

### Club Selection

Choose from **13 clubs** organized by category:

| Category | Clubs |
|----------|-------|
| Woods | Driver (1W), 3-Wood, 5-Wood |
| Irons | 4-Iron through 9-Iron |
| Wedges | PW (45°), GW (50°), SW (56°), LW (60°) |

Selecting a club automatically sets the default clubhead speed, attack angle, and loft for that club.

### Delivery Sliders (entered by you)

You set these values yourself; the flight shown is **estimated from them
(simulated), not measured** from your video or a launch monitor. Pose
analysis measures body motion only.

| Parameter | Range | Description |
|-----------|-------|-------------|
| **Clubhead Speed** | 50–140 mph | Speed of the club at impact (your input) |
| **Attack Angle** | −8° to +8° | Vertical direction of the clubhead (negative = down, positive = up) |
| **Swing Path** | −8° to +8° | Horizontal direction (negative = out-to-in, positive = in-to-out) |
| **Face Angle** | −6° to +6° | Clubface orientation at impact (negative = closed, positive = open) |

### Environmental Conditions

| Parameter | Range | Description |
|-----------|-------|-------------|
| **Wind Speed** | 0–30 mph | Applied in the flight simulator (set in the environment bar above the stage) |
| **Wind Direction** | N–NW (8-point) | Compass direction the wind blows **from** (e.g. NE = headwind/crosswind from the right-front) |
| **Temperature** | 40–100°F | Air density (sea-level model) — hotter air carries further |

Defaults are Sentul/Bogor averages: **5 mph (8 km/h) from NW, 87°F (31°C)** — tweak to your
onsite conditions; all three are live calculation parameters (wind = relative airflow,
temperature = air density). Environment settings apply immediately (live recalc) when changed.

Units toggle (header `yds | m`): imperial = yards + mph + °F; metric = meters + km/h + °C.
The Sun/Moon button toggles the light theme.

### Tracer Theme

Choose from 5 color themes for the tracer ribbon:

- 🟢 **Tour Green** — Classic broadcast green
- 🔵 **Neon Cyan** — Electric cyan
- 🟡 **Championship Gold** — Amber/gold
- 🔴 **Apex Red** — Bold crimson
- 🟣 **Hyper Violet** — Purple/violet

### Shot Presets

Click any preset chip for a pre-configured shot:

| Preset | Club | Description |
|--------|------|-------------|
| **PGA Tour Power Bomb** | Driver | 114 mph, +3.5° attack, high launch low spin |
| **Piercing Draw** | Driver | 108 mph, +3.5° in-to-out path |
| **Controlled Power Fade** | Driver | 109 mph, −2.2° out-to-in path |
| **Tiger Woods Low Stinger** | 4-Iron | 96 mph, −4.2° downward punch |
| **Tour 7-Iron Pin Hunter** | 7-Iron | 86 mph, −4.2° crisp ball-first contact |
| **Over-The-Top Slice (Fault)** | Driver | 96 mph, −5.8° path, common amateur fault |

---

## 4. 3D Shot Tracer

The 3D view renders a full golf fairway scene using Three.js.

### Camera Presets

Click the camera preset buttons at the top-left of the 3D view:

| Preset | Description |
|--------|-------------|
| **Broadcast** | Follow-cam that smoothly tracks the ball from behind and above — like a TV broadcast |
| **Tee Box** | Static view from behind the golfer looking down the fairway |
| **Side** | Profile view from the right side showing the elevation arc |
| **Green** | Looking back from the landing area toward the tee |
| **Top** | Bird's-eye radar view directly overhead |

### Mouse Orbit

Click and drag anywhere in the 3D view to rotate the camera freely. The camera orbits around the current ball position.

### Fullscreen

Click the **fullscreen button** (top-right of the 3D view) to expand the tracer to fill the entire screen. Click again to exit.

### Visual Elements

- **Tracer Ribbon**: Glowing colored tube showing the ball's trajectory
- **Ball**: White sphere with emissive glow that moves along the trajectory during playback
- **Apex Marker**: Yellow rotating diamond at the highest point of flight
- **Landing Ring**: Colored ring on the ground at the carry distance landing point
- **Fairway Stripes**: Alternating dark/light green mow pattern
- **Yardage Signs**: White markers at 50, 100, 150, 200, 250, 300, 350 yards
- **Target Greens**: 5 putting surfaces at 100–300 yards with flagsticks

### Shot Comparison

When two shots are selected for comparison in the Dispersion tab, a second tracer ribbon appears in a contrasting color. This allows direct visual comparison of flight paths.

---

## 5. 2D Visualizations

### Elevation Profile (Top-Right)

A side-view 2D chart showing the ball's height vs. downrange distance:

- **X-axis**: Distance in yards
- **Y-axis**: Height in feet
- **Key markers**: Apex height, carry distance, landing angle
- **Progress scrubber**: Vertical line shows current playback position
- Secondary shot overlay when comparing

### Top-Down Flight Map (Bottom-Right)

An overhead view showing lateral movement:

- **X-axis**: Downrange distance
- **Y-axis**: Lateral deviation (left/right)
- Shows the ball's curvature path (draw/fade/slice/hook)
- Secondary shot overlay when comparing

---

## 6. Playback Controls

Located below the visualization area:

| Control | Description |
|---------|-------------|
| **Play / Pause** | Start or pause the ball flight animation |
| **Reset** | Return the tracer to the start position |
| **Scrubber** | Drag to manually scrub through the flight timeline |
| **Speed** | Adjust playback speed (0.25×, 0.5×, 1×, 2×) |
| **Loop** | Toggle continuous replay of the animation |

The animation duration is automatically set to the shot's hang time (typically 4–7 seconds for a driver).

---

## 7. Telemetry Dashboard

Displays all launch monitor data in a professional grid:

### Key Metrics

| Metric | Description |
|--------|-------------|
| **Smash Factor** | Energy transfer efficiency (ball speed ÷ clubhead speed). Tour average: 1.48–1.50 for driver |
| **Ball Speed** | Initial ball velocity in mph |
| **Launch Angle** | Vertical launch angle in degrees |
| **Dynamic Loft** | Actual loft delivered at impact |
| **Backspin** | Spin rate in RPM affecting trajectory height and stopping power |
| **Sidespin** | Horizontal spin causing draw/fade curvature |
| **Face-to-Path** | Difference between face angle and swing path — the key to shot shape |
| **Carry Distance** | Distance in the air before first bounce (yards) |
| **Total Distance** | Carry + ground roll (yards) |
| **Apex Height** | Maximum ball height in feet |
| **Hang Time** | Total flight duration in seconds |
| **Lateral Deviation** | How far left or right the ball lands from the target line (yards) |
| **Landing Angle** | Angle of descent — steeper angles stop faster |
| **Shot Shape** | AI-classified curve type (Straight, Draw, Fade, Hook, Slice, Push, Pull) |

---

## 8. Swing Biomechanics

Displays body movement data calculated from the swing inputs:

| Metric | Description |
|--------|-------------|
| **Address Spine Angle** | Posture angle at setup (tour avg: ~28°) |
| **Shoulder Turn** | Maximum rotation at the top of backswing |
| **Hip Turn (Top)** | Hip rotation at the top of the backswing |
| **Hip Turn (Impact)** | Hip rotation at the moment of impact — should be less than shoulders |
| **Shaft Lean** | Forward shaft lean at impact (positive = delofting) |
| **Weight Transfer** | Percentage of weight on the lead foot at impact |
| **Wrist Hinge** | Maximum wrist cock angle at the top |
| **Tempo Ratio** | Backswing-to-downswing time ratio (tour ideal: 3.0:1) |
| **Backswing Time** | Duration of the backswing in seconds |
| **Downswing Time** | Duration of the downswing in seconds |

### Phase Timeline

Visual timeline showing the 6 key phases of the golf swing:

1. **P1 — Address**: Setup position
2. **P2 — Takeaway**: Initial movement away from the ball
3. **P3 — Halfway Back**: Club parallel to the ground
4. **P4 — Top**: Maximum backswing position
5. **P7 — Impact**: Moment of ball contact
6. **P8 — Follow-Through**: Post-impact extension

---

## 9. Dispersion & Club Matrix

### Club Matrix Grid

A table showing aggregated statistics for every club based on your shot history:

| Column | Description |
|--------|-------------|
| **Club** | Club name and category |
| **Shots** | Number of shots taken with this club |
| **Avg Carry** | Mean carry distance |
| **Avg Total** | Mean total distance |
| **Avg Ball Speed** | Mean ball speed |
| **Avg Launch** | Mean launch angle |
| **Avg Spin** | Mean spin rate |
| **Dispersion** | Lateral spread (2σ standard deviation in yards) |

When no shots exist for a club, tour-calibrated default values are shown.

### Shot Comparison

1. Switch to the **Comparison** sub-tab
2. Select **Shot A** and **Shot B** from the dropdowns (populated from your session history)
3. Both shots appear overlaid on the 3D tracer, elevation profile, and top-down map
4. Compare trajectories, distances, and curvature side by side

---

## 10. Local Coach

### Swing Analysis Mode

Click **"Analyze Swing"** (button label: *ANALYZE SHOT DELIVERY*) to get local, rule-based feedback — computed instantly in your browser from the shot telemetry. No account, API key, or network connection is needed, and no data leaves your device.

![Local Coach results](docs/validation-assets/03-local-coach.jpg)

**Output includes:**
- **Shot Shape Classification**: based on launch, spin, and delivery angles
- **Strengths**: what the swing does well (launch, contact, angle)
- **Biomechanics Feedback**: body movement observations (pose-enhanced when a video analysis exists)
- **Areas for Improvement (Leaks)**: what needs work
- **Practice Drills**: specific exercises with step-by-step instructions
- **PGA Tour Comparison**: how the metrics compare to tour averages

### Caddy Advisor Mode

Switch to the **Caddy & Wind** tab for course management:

1. Set your **target distance** (yards)
2. Configure **wind speed** and **direction** (headwind/tailwind/crosswind)
3. Set **elevation change** (positive = uphill, negative = downhill)
4. Click **"Calculate Plays-Like"**

**Output includes:**
- **Plays-Like Distance**: effective distance considering wind (headwind ≈ +1.2 yd/mph, tailwind ≈ −0.8 yd/mph) and elevation (≈1 yd per 3 ft)
- **Recommended Club**: suggested club for the adjusted distance
- **Trajectory Style**: suggested ball flight (e.g., "knockdown punch")
- **Aim Offset**: where to aim to account for wind drift
- **Strategy Note**: course-management advice

### Runs Locally

Coaching is a deterministic local rule engine (`coachRules.ts`): the same shot always produces the same analysis, online or offline. There is no server AI and nothing to configure.

---

## 11. Webcam Swing Recorder

### Recording a Swing

1. Navigate to the **Webcam** tab
2. Grant camera permission when prompted
3. Position yourself so your full body is visible
4. Click **Record** to start capturing
5. Perform your swing
6. Click **Stop** to end recording

### Uploading a Video

1. Click **Upload Swing** in the top header, **drop a video file anywhere on
   the recorder panel**, or tap **Try the sample swing** on the first-run
   card to analyse the bundled sample clip (Kampus Production via Pexels)
2. Select a video file (**MP4 or WebM**, maximum 100 MB)
3. Use a clip of **one swing, 2–30 seconds** — trim with the Trim start/end sliders if needed
4. Videos uploaded from the header, dropped, or loaded as the sample are
   analysed automatically; recordings ask you to press **Analyze swing**

If your browser lacks WebAssembly, WebGL, camera access or IndexedDB, a
dismissible banner says so up front — a recent Chrome or Edge gives the
most reliable experience. Activation counters (sample/upload started,
analyses completed/gated, preflight warnings) are kept only in this
device's browser storage; nothing is sent anywhere.

### Analyzing the Swing

1. After recording or uploading, click **Analyze swing** (header uploads start automatically)
2. The app uses MediaPipe pose detection to track 33 body landmarks, sampled through the clip
3. A skeleton overlay is rendered over your video showing body positions per phase
4. The phase timeline shows detected swing phases (P1 Address → P2 Takeaway → P4 Top → P5 Transition → P7 Impact → P8 Finish) — drag markers to correct them; metrics recalculate, and *Reset to auto* restores the detected phases
5. Confidence labels indicate the quality of each metric. A metric shown as **—** means it could not be estimated plausibly from that clip (the app suppresses nonsense values rather than guessing)

![Analysed swing video with skeleton overlay (validated Dec 2026)](docs/validation-assets/video-suvichaya-after-analysis.jpg)

### Capture Preflight Check

Before the full analysis, the app samples a few frames to estimate how
large you are in the frame and whether the clip is dark or blurry. Good
clips proceed straight to analysis. If the check warns (for example, you
occupy only a small part of the frame), a banner explains why and offers
**Analyse anyway** — you can always override it. Live webcam recording
shows a static “full body inside this box” guide instead. If your clip is
slow-motion phone footage, set the **Footage** selector (Normal / 120 fps /
240 fps) before analysing; the label is stored with the session and tempo
ratio is unaffected by slow motion.

### Pose Analysis Metrics

| Metric | Description |
|--------|-------------|
| **Quality Score** | Overall confidence (0–100%) from pose-detection coverage + landmark confidence (capped when coverage is sparse) |
| **Center Shift** | Lateral weight-shift proxy at impact (address → impact) |
| **Head Movement** | Head-movement proxy, address → impact (lower = steadier) |
| **Spine Angle** | Spine tilt from vertical at address (side view reads most meaningfully — see below) |
| **Tempo Ratio** | Measured backswing:downswing timing (shown only when the detected phases are plausible) |

> **Tips for good analysis** (validated on real swing videos, Dec 2026):
> - **One swing per clip**, trimmed to just that swing, works best — phase detection windows the **first complete swing** in the clip, so if you want a later swing analysed, trim to it (or drag the phase markers to correct them).
> - **Fill the frame**: your full body should occupy at least ~half the frame height. Tiny subjects track intermittently and metrics are suppressed.
> - **Side view (DTL)** reads spine/tempo best; face-on shoulders/tilt read best from the front. Rear/elevated views under-read spine tilt.
> - Portrait phone videos analyse from the full frame, but the preview centre-crops — the skeleton overlay is the reliable visual reference.
> - Analysis time depends on clip length and your device (hardware video decoding helps a lot); a progress percentage is shown while it runs. In headless test conditions a 14-second clip took ~25 seconds including page load and checks — real laptops are typically faster.

---

## 12. Session History

Every completed video analysis is saved automatically — analysis data **and the source video** — in your browser's IndexedDB storage. Nothing is uploaded to a server.

![Session History with saved sessions](docs/validation-assets/video-suvichaya-history.jpg)

### Viewing History

Click the **Session History** sub-tab to see saved sessions as cards showing:

- File name, source (Upload/Webcam), camera perspective, timestamp
- Quality badge, tempo and spine estimates, detected phase count

### Managing Sessions

- **Reopen**: restores the session's video, skeleton playback, phases, and metrics into the recorder/biomechanics views
- **Compare**: select two sessions for a side-by-side metric comparison
- **JSON** (per card): downloads the full session (pose frames, phases, metrics, quality) as a `.json` file
- **Export CSV** (panel header): downloads all sessions as a metrics spreadsheet (one row per session)
- **Import JSON** (panel header): loads a session file exported from this app on another device/browser. The video itself is not part of the export, so imported sessions restore analysis data only
- **Delete**: removes the session and its stored video

The panel header also shows how much local storage your sessions use on
this device (where the browser reports it).

### Before / After Compare and Progress

Selecting two sessions (**Compare** on each card) shows synced Before/After
playback: both stored videos play in step by swing progress (address →
finish of each clip) with skeleton overlays, a scrubber, and a per-metric
delta table (tempo, spine, backswing/downswing, quality). Sessions whose
video is not stored on this device (legacy or imported) show the deltas
without synced playback. With three or more sessions, a **Progress by
club** dashboard summarizes tempo and quality trends per club (sessions
saved before club tracking group as “Unknown”); after a coach analysis,
the Local Coach also offers a dated 7-day practice plan built from its
drills — tick days off as you practise, then re-analyse and compare.

### Sharing a Result

After an analysis, the recorder panel offers a branded **Share card
(PNG)** download (quality, tempo, spine and club) and a **Print / PDF
report** (metrics, phase timings and quality notes). Both are generated
locally in your browser.

### Persistence

Sessions persist in IndexedDB on this device/browser profile. Clearing site data, or deleting a session, removes them permanently — export JSON/CSV if you need a backup. (Accounts/sync are planned; export is the portability story today.)

---

## 13. Troubleshooting

### Common Issues

| Issue | Solution |
|-------|----------|
| **3D view is black** | Ensure WebGL is enabled in your browser. Try Chrome or Firefox. |
| **Camera not working** | Check browser permissions for camera access. Ensure no other app is using the camera. |
| **Coach shows nothing** | The Local Coach needs no key or network — click **ANALYZE SHOT DELIVERY** in the Local Coach tab. |
| **Pose detection is inaccurate / metrics show —** | Keep your full body large in frame (≥½ frame height), one swing per clip, good lighting, uncluttered background. Manual phase correction is available on the Phase Timeline. See §11 tips. |
| **Framing check warns before analysis** | The preflight sampled only a few frames and estimates you are small/dark/blurry in frame. Re-shoot closer with full body in frame and steady camera — or tap **Analyse anyway** to proceed regardless. |
| **Performance is slow** | Close other browser tabs. The 3D renderer uses `high-performance` GPU preference. |
| **Shot looks unrealistic** | Check that attack angle, swing path, and face angle are within realistic ranges. |

### Browser Requirements

- WebGL support (for 3D rendering)
- Camera access (for webcam features)
- IndexedDB enabled (for session/video persistence)
- Recommended: Chrome 90+ for best MediaPipe performance

### Pose Quality Messages

If you see *"Pose was not found in enough sampled frames…"* the golfer was too small/occluded for reliable tracking: metrics that cannot be estimated plausibly are shown as **—** instead of guesses. Re-shoot closer with your full body in frame. Tempo likewise shows **—** when detected phase timings are implausible — trim to the one swing you want analysed (detection windows the first complete swing) or drag the phase markers to correct them.

### Local-Only Data

There is no account, cloud sync, or server AI in this edition: shots, sessions, and videos stay in your browser (IndexedDB), and coaching runs locally. Use the JSON/CSV export in Session History (§12) for backups.

---

*SwingSight Web — Professional Golf Swing Analysis (local-only edition). Validated against real swing videos Dec 2026 — see `docs/VALIDATION-2026-12-15.md`.*
