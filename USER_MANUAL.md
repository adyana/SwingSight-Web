# SwingSight Web — User Manual

**Version 1.0.0**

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
10. [Gemini AI Pro Coach](#10-gemini-ai-pro-coach)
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

### Your First Shot

1. Select a club from the **Club Selector** dropdown (top-left)
2. Adjust the **Clubhead Speed** slider
3. Set **Attack Angle**, **Swing Path**, and **Face Angle** as desired
4. Click the **"Fire Shot"** button (or press any of the **Shot Preset** chips)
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
- **Gemini AI Pro Coach**: AI analysis and caddy advisor
- **Session History**: All shots in the current session

---

## 3. Shot Configuration Panel

### Club Selection

Choose from **15 clubs** organized by category:

| Category | Clubs |
|----------|-------|
| Woods | Driver (1W), 3-Wood, 5-Wood |
| Irons | 4-Iron through 9-Iron |
| Wedges | PW (45°), GW (50°), SW (56°), LW (60°) |

Selecting a club automatically sets the default clubhead speed, attack angle, and loft for that club.

### Delivery Sliders

| Parameter | Range | Description |
|-----------|-------|-------------|
| **Clubhead Speed** | 40–130 mph | Speed of the club at impact |
| **Attack Angle** | −10° to +10° | Vertical direction of the clubhead (negative = down, positive = up) |
| **Swing Path** | −10° to +10° | Horizontal direction (negative = out-to-in, positive = in-to-out) |
| **Face Angle** | −10° to +10° | Clubface orientation at impact (negative = closed, positive = open) |

### Environmental Conditions

| Parameter | Range | Description |
|-----------|-------|-------------|
| **Wind Speed** | 0–40 mph | Headwind/tailwind/crosswind component |
| **Wind Direction** | 0–360° | Compass bearing of the wind |
| **Temperature** | 30–110°F | Affects air density and ball flight |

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

## 10. Gemini AI Pro Coach

### Swing Analysis Mode

Click **"Analyze Swing"** to get AI-powered feedback:

**Output includes:**
- **Shot Shape Classification**: AI-read of the shot pattern
- **Strengths**: What the swing does well (launch, contact, angle)
- **Biomechanics Feedback**: Body movement observations
- **Areas for Improvement (Leaks)**: What needs work
- **Practice Drills**: Specific exercises with step-by-step instructions
- **PGA Tour Comparison**: How the metrics compare to tour averages

### Caddy Advisor Mode

Switch to the **Caddy** tab for course management:

1. Set your **target distance** (yards)
2. Configure **wind speed** and **wind direction** (Headwind/Tailwind/Crosswind)
3. Set **elevation change** (positive = uphill, negative = downhill)
4. Set **temperature**
5. Click **"Calculate Plays-Like"**

**Output includes:**
- **Plays-Like Distance**: Effective distance considering wind/elevation/temp
- **Recommended Club**: Suggested club for the adjusted distance
- **Trajectory Style**: Suggested ball flight (e.g., "knockdown punch")
- **Aim Offset**: Where to aim to account for wind drift
- **Strategy Note**: Detailed course management advice

### Offline Fallback

If the Gemini API is unavailable (no key, network error, or server error), the app automatically falls back to a local PGA-calibrated engine that provides analysis using the same data points. A fallback badge will indicate when the local engine is being used.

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

1. Click **Upload Video**
2. Select a video file (MP4, WebM, MOV, or AVI)
3. Maximum file size: 100 MB
4. The video will be loaded for analysis

### Analyzing the Swing

1. After recording or uploading, click **Analyze**
2. The app uses MediaPipe pose detection to track 33 body landmarks
3. A skeleton overlay is rendered showing your body positions
4. The phase timeline shows detected swing phases (Address → Backswing Top → Impact → Follow-Through)
5. Confidence labels indicate the quality of each metric

### Pose Analysis Metrics

| Metric | Description |
|--------|-------------|
| **Quality Score** | Overall confidence (0–100%) based on pose detection confidence |
| **Center of Shift** | Lateral weight shift proxy (lower = more stable) |
| **Head Movement** | Head movement proxy (lower = better) |
| **Spine Angle** | Estimated spine angle from side-view video |
| **Tempo Ratio** | Measured backswing:downswing timing |

> **Tip**: Side-view recordings produce the most accurate pose analysis. Ensure good lighting and a clear background.

---

## 12. Session History

All shots taken during the session are automatically saved to localStorage.

### Viewing History

Click the **Session History** sub-tab to see a list of all recorded shots:

- Shot name (e.g., "Driver (Draw) #3")
- Club, curve type, carry distance, total distance
- Timestamp

### Managing History

- **Clear History**: Click the clear button to remove all stored shots (with confirmation dialog)
- **Select a Shot**: Click any history item to load it as the current shot

### Persistence

Session data persists in your browser's localStorage. Closing and reopening the browser will retain your session until you explicitly clear it.

---

## 13. Troubleshooting

### Common Issues

| Issue | Solution |
|-------|----------|
| **3D view is black** | Ensure WebGL is enabled in your browser. Try Chrome or Firefox. |
| **Camera not working** | Check browser permissions for camera access. Ensure no other app is using the camera. |
| **AI analysis fails** | Verify your `GEMINI_API_KEY` is set in `.env.local`. The app will use local fallback. |
| **Pose detection is inaccurate** | Use a side-view recording with good lighting. Ensure full body is visible. |
| **Performance is slow** | Close other browser tabs. The 3D renderer uses `high-performance` GPU preference. |
| **Shot looks unrealistic** | Check that attack angle, swing path, and face angle are within realistic ranges. |

### Browser Requirements

- WebGL support (for 3D rendering)
- Camera access (for webcam features)
- localStorage enabled (for session persistence)
- Recommended: Chrome 90+ for best MediaPipe performance

### API Errors

If you see "Server error" messages from the AI coach:
1. Check your internet connection
2. Verify the Gemini API key is valid
3. The app will automatically fall back to local analysis

---

*SwingSight Web v1.0.0 — Professional Golf Swing Analysis*
