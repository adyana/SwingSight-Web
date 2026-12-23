import React, { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import { GOLF_CLUBS, TRACER_THEMES } from './data/golfClubs';
import { ShotTelemetry, ClubSpec, ShotPreset, TracerThemeConfig } from './types/golf';
import type { SwingAnalysisResult } from './types/swingAnalysis';
import { calculateShotFlight } from './utils/physics';
import {
  DistanceUnitContext,
  fmtDist,
  fmtHeightFt,
  fmtSpeed,
  fmtTemp,
  speedValue,
  tempValue,
  displayToMph,
  displayToFahrenheit,
  type DistanceUnit,
} from './utils/units';
import { validateVideoFile } from './utils/uploadValidation';

// Components
// Three.js tracer is lazy-loaded: it is the largest dependency and only the
// 3D/multi-angle views need it, so first paint shouldn't pay for it.
const Fairway3DTracer = lazy(() =>
  import('./components/tracer/Fairway3DTracer').then((m) => ({ default: m.Fairway3DTracer })),
);
const Fairway3DFallback = (
  <div className="w-full h-[420px] flex items-center justify-center bg-slate-950/80 rounded-xl border border-slate-800 text-xs font-mono text-slate-400">
    Loading 3D tracer…
  </div>
);
import { ElevationProfile2D } from './components/tracer/ElevationProfile2D';
import { TopDownFlightMap } from './components/tracer/TopDownFlightMap';
import { PlaybackControls } from './components/tracer/PlaybackControls';
import { TelemetryDashboard } from './components/telemetry/TelemetryDashboard';
import { BiomechanicsKinematics } from './components/biomechanics/BiomechanicsKinematics';
import { WebcamSwingRecorder, type RestoredSession } from './components/recorder/WebcamSwingRecorder';
import { loadSwingVideo } from './utils/swingSessionStore';
import type { PersistedSwingSession } from './types/swingAnalysis';
import { DispersionClubMatrix } from './components/dispersion/DispersionClubMatrix';
import { LocalCoach } from './components/coach/LocalCoach';
import { SessionHistoryPanel } from './components/session/SessionHistoryPanel';
import { History } from 'lucide-react';

import {
  Activity,
  AlertCircle,
  Compass,
  Layers,
  Sparkles,
  Tv,
  Camera,
  Wind,
  Thermometer,
  Zap,
  Upload,
  Sun,
  Moon,
} from 'lucide-react';
import packageJson from '../package.json';

/** Compass point label for a FROM-direction in degrees (0=N, 90=E, …). */
function compassPoint(deg: number): string {
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return points[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

export default function App() {
  // Current Club & Physics Delivery Settings
  const [selectedClub, setSelectedClub] = useState<ClubSpec>(GOLF_CLUBS[0]); // Driver
  const [clubheadSpeed, setClubheadSpeed] = useState<number>(114.0);
  const [attackAngle, setAttackAngle] = useState<number>(3.0);
  const [swingPath, setSwingPath] = useState<number>(2.5);
  const [faceAngle, setFaceAngle] = useState<number>(1.0);

  // Environmental conditions
  const [windSpeedMph, setWindSpeedMph] = useState<number>(5.0);
  const [windDirectionDeg, setWindDirectionDeg] = useState<number>(315.0) // NW prevailing, Sentul/Bogor average (see docs);
  const [tempF, setTempF] = useState<number>(87.0) // 87F ~31C Sentul/Bogor daytime average;

  // Tracer Theme
  const [selectedTheme, setSelectedTheme] = useState<TracerThemeConfig>(TRACER_THEMES[0]); // Tour Emerald

  // Light/dark site theme (persisted; class on <html> drives CSS overrides)
  const [isLightTheme, setIsLightTheme] = useState<boolean>(() => {
    try {
      return localStorage.getItem('swingsight.theme') === 'light';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    document.documentElement.classList.toggle('theme-light', isLightTheme);
    document.documentElement.style.colorScheme = isLightTheme ? 'light' : 'dark';
    try {
      localStorage.setItem('swingsight.theme', isLightTheme ? 'light' : 'dark');
    } catch {
      /* private mode: preference just won't persist */
    }
  }, [isLightTheme]);

  // Display distance units (internal data stays yards/feet)
  const [distanceUnit, setDistanceUnit] = useState<DistanceUnit>(() => {
    try {
      return localStorage.getItem('swingsight.distanceUnit') === 'm' ? 'm' : 'yd';
    } catch {
      return 'yd';
    }
  });
  const changeDistanceUnit = (u: DistanceUnit) => {
    setDistanceUnit(u);
    try {
      localStorage.setItem('swingsight.distanceUnit', u);
    } catch {
      /* private mode: preference just won't persist */
    }
  };

  // Playback Animation State
  const [progress, setProgress] = useState<number>(1.0); // 0.0 to 1.0
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [isLooping, setIsLooping] = useState<boolean>(false);

  // Active View Tab
  // '3d' | 'elevation' | 'topdown' | 'split' | 'webcam' | 'biomechanics' | 'dispersion' | 'ai'
  const [activeMainTab, setActiveMainTab] = useState<'3d' | 'elevation' | 'topdown' | 'split' | 'webcam'>('3d');
  const [activeSubTab, setActiveSubTab] = useState<'telemetry' | 'biomechanics' | 'dispersion' | 'ai' | 'history'>('telemetry');

  // Comparison Shot (for dual overlay)
  const [comparisonShot, setComparisonShot] = useState<ShotTelemetry | null>(null);
  const [comparisonTheme] = useState<TracerThemeConfig>(TRACER_THEMES[4]); // Tour Violet/Pink (fixed comparison color)
  const [latestSwingAnalysis, setLatestSwingAnalysis] = useState<SwingAnalysisResult | null>(null);
  /** Where the on-screen flight numbers came from. Pose video cannot measure
   *  ball flight, so the tracer is ALWAYS simulated — this label says which
   *  inputs drove the simulation (2026-12-20: defaults were silently shown
   *  as if they were the analysed swing's numbers). */
  const [shotProvenance, setShotProvenance] = useState<'cleared' | 'demo' | 'entered' | 'preset' | 'video-estimate'>('cleared');
  /** Cleared = no shot yet (first load / after NEW SESSION): all flight
   *  metrics display blank instead of default/demo numbers. */
  const isCleared = shotProvenance === 'cleared';
  /** Persisted session reopened from Session History (with its stored video). */
  const [restoredSession, setRestoredSession] = useState<RestoredSession | null>(null);
  /** Incremented by NEW SESSION to fully remount the recorder (clears its
   *  internal analysis/video/anchor state). */
  const [sessionResetId, setSessionResetId] = useState(0);

  // External swing-video upload — driven by the main-page header Upload button.
  const [externalUpload, setExternalUpload] = useState<{ id: number; file: File } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const headerUploadInputRef = useRef<HTMLInputElement>(null);
  const uploadRequestIdRef = useRef(0);

  // Initial Shot Telemetry Generation
  const [currentShot, setCurrentShot] = useState<ShotTelemetry>(() => {
    return calculateShotFlight({
      club: GOLF_CLUBS[0],
      clubheadSpeed: 114.0,
      attackAngle: 3.0,
      swingPath: 2.5,
      faceAngle: 1.0,
      windSpeedMph: 5,
      windDirectionDeg: 315.0,
      tempF: 87,
      shotName: 'PGA Power Draw #1',
    });
  });

  // Shot History Log for Dispersion & Matrix — starts empty (cleared state);
  // shots are appended on LAUNCH / preset / video analysis.
  const [shotHistory, setShotHistory] = useState<ShotTelemetry[]>([]);

  /** Fold pose-measured biomechanics into a freshly calculated flight. */
  const withMeasuredBiomechanics = useCallback(
    (flight: ShotTelemetry, analysis: SwingAnalysisResult | null): ShotTelemetry => {
      if (!analysis) return flight;
      const m = analysis.metrics;
      const biomechanics = { ...flight.biomechanics };
      if (m.spineAngleEstimate != null) biomechanics.addressSpine = m.spineAngleEstimate;
      if (m.tempoRatio != null) biomechanics.tempoRatio = m.tempoRatio;
      if (m.backswingTimeSec != null) biomechanics.backswingTimeSec = m.backswingTimeSec;
      if (m.downswingTimeSec != null) biomechanics.downswingTimeSec = m.downswingTimeSec;
      return { ...flight, biomechanics };
    },
    [],
  );

  /** Recalculate the flight immediately from delivery/environment overrides
   *  and mark its provenance. Used by club/slider/wind changes so moving a
   *  control visibly updates the tracer (previously inert until LAUNCH). */
  const applyDeliveryInputs = useCallback(
    (
      overrides: Partial<{
        club: ClubSpec;
        clubheadSpeed: number;
        attackAngle: number;
        swingPath: number;
        faceAngle: number;
        windSpeedMph: number;
        windDirectionDeg: number;
        tempF: number;
      }>,
      provenance: 'entered' | 'preset' | 'video-estimate',
      shotName?: string,
    ): ShotTelemetry => {
      const club = overrides.club ?? selectedClub;
      const nextClubheadSpeed = overrides.clubheadSpeed ?? clubheadSpeed;
      const nextAttackAngle = overrides.attackAngle ?? attackAngle;
      const nextSwingPath = overrides.swingPath ?? swingPath;
      const nextFaceAngle = overrides.faceAngle ?? faceAngle;
      if (overrides.club) setSelectedClub(overrides.club);
      if (overrides.clubheadSpeed != null) setClubheadSpeed(overrides.clubheadSpeed);
      if (overrides.attackAngle != null) setAttackAngle(overrides.attackAngle);
      if (overrides.swingPath != null) setSwingPath(overrides.swingPath);
      if (overrides.faceAngle != null) setFaceAngle(overrides.faceAngle);
      if (overrides.windSpeedMph != null) setWindSpeedMph(overrides.windSpeedMph);
      if (overrides.windDirectionDeg != null) setWindDirectionDeg(overrides.windDirectionDeg);
      if (overrides.tempF != null) setTempF(overrides.tempF);

      const flight = calculateShotFlight({
        club,
        clubheadSpeed: nextClubheadSpeed,
        attackAngle: nextAttackAngle,
        swingPath: nextSwingPath,
        faceAngle: nextFaceAngle,
        windSpeedMph: overrides.windSpeedMph ?? windSpeedMph,
        windDirectionDeg: overrides.windDirectionDeg ?? windDirectionDeg,
        tempF: overrides.tempF ?? tempF,
        shotName:
          shotName ??
          `${club.name} (${nextSwingPath > 1.5 ? 'Draw' : nextSwingPath < -1.5 ? 'Fade' : 'Straight'})`,
      });
      const merged = withMeasuredBiomechanics(flight, latestSwingAnalysis);
      setCurrentShot(merged);
      setShotProvenance(provenance);
      return merged;
    },
    [
      selectedClub,
      clubheadSpeed,
      attackAngle,
      swingPath,
      faceAngle,
      windSpeedMph,
      windDirectionDeg,
      tempF,
      latestSwingAnalysis,
      withMeasuredBiomechanics,
    ],
  );

  // Recalculate shot when parameters change or trigger is clicked
  const handleTriggerNewShot = useCallback(() => {
    const newShot = calculateShotFlight({
      club: selectedClub,
      clubheadSpeed,
      attackAngle,
      swingPath,
      faceAngle,
      windSpeedMph,
      windDirectionDeg,
      tempF,
      shotName: `${selectedClub.shortName} (${swingPath > 1.5 ? 'Draw' : swingPath < -1.5 ? 'Fade' : 'Straight'}) #${shotHistory.length + 1}`,
    });

    setCurrentShot(newShot);
    setShotProvenance('entered');
    setShotHistory((prev) => [newShot, ...prev]);
    setProgress(0.0);
    setIsPlaying(true);
  }, [
    selectedClub,
    clubheadSpeed,
    attackAngle,
    swingPath,
    faceAngle,
    windSpeedMph,
    windDirectionDeg,
    tempF,
    shotHistory.length,
  ]);

  // Reopen a persisted session: load its stored video (if any) and hand the
  // whole session to the recorder so skeleton playback works on reopen.
  const handleReopenSession = useCallback(async (session: PersistedSwingSession) => {
    setLatestSwingAnalysis(session.analysis);
    const videoBlob = await loadSwingVideo(session.id).catch(() => null);
    setRestoredSession({ session, videoBlob });
    setActiveMainTab('webcam');
    setActiveSubTab('biomechanics');
  }, []);

  // When pose analysis completes, estimate a simulated flight from the
  // measured tempo and show THAT in the tracer — previously only the
  // biomechanics fields were replaced and the PGA-default flight (ball
  // speed/spin/smash/carry) silently stayed on screen for every video.
  // Honesty: pose video cannot measure clubhead/ball speed, so the speed is
  // an anchored ESTIMATE, labelled 'video-estimate' in the UI and
  // overridable via the delivery sliders. The estimate blends backswing
  // and downswing tempo (geometric mean vs references 0.75s/0.26s at the
  // club's reference speed); downswing is down-weighted when it looks
  // implausible (>0.45s usually means a late P7 reading, which previously
  // halved the estimate — e.g. video #2 came out ~80m carry for a full
  // adult driver swing). Factor clamped to [0.65, 1.30] of club default.
  const handleAnalysisComplete = useCallback(
    (analysis: SwingAnalysisResult) => {
      setLatestSwingAnalysis(analysis);
      const m = analysis.metrics;
      const clampFactor = (v: number) => Math.max(0.65, Math.min(1.3, v));
      // Plausibility gate: pose timing from playback capture varies run to
      // run (documented 2026-12-20: same clip yielded downswing 0.33s one
      // run, 1.9s the next). Only trust the tempo blend when all timings
      // are in golf-plausible ranges; otherwise fall back to the club
      // reference speed (factor 1) — a stable amateur baseline beats a
      // wild swing between 74m and 218m carry estimates for one video.
      const timingsReliable =
        m.tempoRatio != null &&
        m.backswingTimeSec != null && m.backswingTimeSec >= 0.35 && m.backswingTimeSec <= 1.3 &&
        m.downswingTimeSec != null && m.downswingTimeSec >= 0.12 && m.downswingTimeSec <= 0.5;
      const fBack = timingsReliable ? clampFactor(0.75 / m.backswingTimeSec!) : 1;
      const fDown = timingsReliable ? clampFactor(0.26 / m.downswingTimeSec!) : 1;
      const wDown = 0.4;
      const tempoFactor = timingsReliable
        ? Math.max(0.8, Math.min(1.15, Math.exp((1 - wDown) * Math.log(fBack) + wDown * Math.log(fDown))))
        : 1;
      const estimatedSpeed = Math.round(selectedClub.defaultSpeed * tempoFactor * 10) / 10;

      const flight = calculateShotFlight({
        club: selectedClub,
        clubheadSpeed: estimatedSpeed,
        attackAngle: selectedClub.defaultAttackAngle,
        swingPath: 0,
        faceAngle: 0,
        windSpeedMph,
        windDirectionDeg,
        tempF,
        shotName: `${selectedClub.name} · Video-estimated swing`,
      });
      const merged = withMeasuredBiomechanics(flight, analysis);
      setClubheadSpeed(estimatedSpeed);
      setAttackAngle(selectedClub.defaultAttackAngle);
      setSwingPath(0);
      setFaceAngle(0);
      setCurrentShot(merged);
      setShotProvenance('video-estimate');
      setShotHistory((prev) => [merged, ...prev]);
      // Stay on the recorder so the user can review skeleton/phases first;
      // the updated flight is one click away on the 3D tab (2026-12-20:
      // auto-jumping to 3D on every analysis was reported as a bug).
      setProgress(0.0);
    },
    [selectedClub, windSpeedMph, windDirectionDeg, tempF, withMeasuredBiomechanics],
  );

  // Main-page "Upload Swing" — validate the chosen video, jump to the swing
  // video view, and hand the file straight into the swing-analysis engine
  // (the WebcamSwingRecorder auto-runs pose analysis once it loads).
  const handleHeaderUpload = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const validation = validateVideoFile(file);
    if (!validation.valid) {
      setUploadError(validation.errorMessage);
      return;
    }

    setUploadError(null);
    uploadRequestIdRef.current += 1;
    setExternalUpload({ id: uploadRequestIdRef.current, file });
    setActiveMainTab('webcam');
  }, []);

  // Handle Preset Selection
  const handlePresetSelect = (preset: ShotPreset) => {
    const targetClub = GOLF_CLUBS.find((c) => c.id === preset.clubId) || selectedClub;
    setSelectedClub(targetClub);
    setClubheadSpeed(preset.clubheadSpeed);
    setAttackAngle(preset.attackAngle);
    setSwingPath(preset.swingPath);
    setFaceAngle(preset.faceAngle);

    const newShot = calculateShotFlight({
      club: targetClub,
      clubheadSpeed: preset.clubheadSpeed,
      attackAngle: preset.attackAngle,
      swingPath: preset.swingPath,
      faceAngle: preset.faceAngle,
      windSpeedMph,
      windDirectionDeg,
      tempF,
      shotName: `${preset.name} #${shotHistory.length + 1}`,
    });

    setCurrentShot(newShot);
    setShotProvenance('preset');
    setShotHistory((prev) => [newShot, ...prev]);
    setProgress(0.0);
    setIsPlaying(true);
  };

  // Playback Animation Ticker
  useEffect(() => {
    if (!isPlaying) return;

    let lastTime = performance.now();
    let animId: number;

    const tick = (now: number) => {
      const deltaSec = (now - lastTime) / 1000;
      lastTime = now;

      // Rate of progress: 1.0 total progress in shot.hangTime seconds
      const step = (deltaSec / currentShot.hangTime) * playbackSpeed;

      setProgress((prev) => {
        const next = prev + step;
        if (next >= 1.0) {
          if (isLooping) {
            return 0.0;
          } else {
            setIsPlaying(false);
            return 1.0;
          }
        }
        return next;
      });

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [isPlaying, playbackSpeed, isLooping, currentShot.hangTime]);

  /** NEW SESSION: full reset to the first-run state — clears the live
   *  analysis, uploaded/restored video (recorder remounts via key), ball
   *  anchor (recorder-internal), comparison shot, delivery/environment
   *  inputs back to defaults, and the demo shot history. Persisted
   *  Session History in IndexedDB is NOT deleted. (2026-12-20: the button
   *  previously only trimmed the history list and reset progress, leaving
   *  the old analysis/video/skeleton on screen.) */
  const handleNewSession = useCallback(() => {
    const demoShot = calculateShotFlight({
      club: GOLF_CLUBS[0],
      clubheadSpeed: 114.0,
      attackAngle: 3.0,
      swingPath: 2.5,
      faceAngle: 1.0,
      windSpeedMph: 5,
      windDirectionDeg: 315.0,
      tempF: 87,
      shotName: 'PGA Power Draw #1',
    });
    setLatestSwingAnalysis(null);
    setRestoredSession(null);
    setExternalUpload(null);
    setComparisonShot(null);
    setSelectedClub(GOLF_CLUBS[0]);
    setClubheadSpeed(114.0);
    setAttackAngle(3.0);
    setSwingPath(2.5);
    setFaceAngle(1.0);
    setWindSpeedMph(5.0);
    setWindDirectionDeg(315.0);
    setTempF(87.0);
    // Keep a demo shot object internally (recorder defaults), but the
    // provenance is 'cleared': every flight metric displays blank until a
    // LAUNCH / preset / video analysis produces a real (simulated) shot.
    setCurrentShot(demoShot);
    setShotProvenance('cleared');
    setShotHistory([]);
    setProgress(0.0);
    setIsPlaying(false);
    setSessionResetId((id) => id + 1);
    setActiveMainTab('webcam');
    setActiveSubTab('telemetry');
  }, []);

  // Handle Club Change — recalculate immediately so the tracer/telemetry
  // never show one club's flight under another club's name.
  const handleClubChange = (club: ClubSpec) => {
    applyDeliveryInputs(
      { club, clubheadSpeed: club.defaultSpeed, attackAngle: club.defaultAttackAngle },
      'entered',
      `${club.name} · ${fmtSpeed(club.defaultSpeed, distanceUnit, 0)} reference`,
    );
  };

  return (
    <DistanceUnitContext.Provider value={distanceUnit}>
    <div className="min-h-screen bg-[#0A0C10] text-slate-200 flex flex-col font-sans selection:bg-emerald-500 selection:text-slate-950">
      {/* Sleek Header Bar */}
      <header className="min-h-16 flex-wrap gap-y-2 py-2 border-b border-slate-800 flex items-center justify-between px-4 lg:px-8 bg-slate-900/50 backdrop-blur-md sticky top-0 z-50">
        {/* Logo & Branding */}
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 bg-emerald-500 rounded-lg flex items-center justify-center shadow-lg shadow-emerald-500/20">
            <svg className="w-6 h-6 text-slate-950" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-white font-sans">
                SwingSight <span className="text-emerald-400 font-mono text-xs ml-1">WEB v{packageJson.version} (beta)</span>
              </h1>
            </div>
            <p className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">
              Golf Swing Analyzer &amp; 3D Shot Tracer
            </p>
          </div>
        </div>

        {/* Center Environmental Badges */}
        <div className="hidden md:flex items-center gap-3">
          <div className="flex items-center gap-1.5 bg-slate-950/60 px-3 py-1.5 rounded-lg border border-slate-800 text-xs font-mono text-slate-300">
            <Wind className="w-3.5 h-3.5 text-emerald-400" />
            <span>{fmtSpeed(windSpeedMph, distanceUnit, 0)} {compassPoint(windDirectionDeg)}</span>
          </div>
          <div className="flex items-center gap-1.5 bg-slate-950/60 px-3 py-1.5 rounded-lg border border-slate-800 text-xs font-mono text-slate-300">
            <Thermometer className="w-3.5 h-3.5 text-cyan-400" />
            <span>{fmtTemp(tempF, distanceUnit)}</span>
          </div>
        </div>

        {/* Right Side: Active Profile & Action Buttons */}
        <div className="flex items-center gap-4 lg:gap-6">
          <div className="hidden sm:flex flex-col items-end">
            <span className="text-[10px] text-slate-500 uppercase font-mono tracking-wider">Active Profile</span>
            <span className="text-xs font-medium text-slate-200">
              {selectedClub.name} / {selectedClub.defaultLoft}°
            </span>
          </div>
          <div className="hidden sm:block h-7 w-px bg-slate-800" />
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              id="theme-toggle"
              onClick={() => setIsLightTheme((v) => !v)}
              className="p-2 bg-slate-950/80 border border-slate-800 hover:border-emerald-500/50 text-slate-300 hover:text-emerald-300 rounded-lg transition-colors"
              title={isLightTheme ? 'Switch to dark theme' : 'Switch to light theme'}
              aria-label={isLightTheme ? 'Switch to dark theme' : 'Switch to light theme'}
            >
              {isLightTheme ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
            <div
              className="flex items-center bg-slate-950/80 p-0.5 rounded-lg border border-slate-800 text-[11px] font-mono"
              title="Measurement system: imperial (yds, mph, °F) or metric (m, km/h, °C). Internal physics stays yards/feet/mph/°F; display converts."
            >
              <button
                id="unit-toggle-yd"
                onClick={() => changeDistanceUnit('yd')}
                className={`px-2 py-1 rounded-md transition-all ${distanceUnit === 'yd' ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-slate-200'}`}
              >
                yds
              </button>
              <button
                id="unit-toggle-m"
                onClick={() => changeDistanceUnit('m')}
                className={`px-2 py-1 rounded-md transition-all ${distanceUnit === 'm' ? 'bg-emerald-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-slate-200'}`}
              >
                m
              </button>
            </div>
            <button
              id="header-btn-upload-swing-video"
              onClick={() => headerUploadInputRef.current?.click()}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-800/80 border border-slate-700 hover:border-emerald-500/50 text-slate-200 hover:text-emerald-300 text-xs font-mono font-semibold uppercase tracking-wider rounded-lg transition-colors"
              title="Upload a swing video and run the swing-analysis engine"
            >
              <Upload className="w-3.5 h-3.5 text-emerald-400" />
              <span>Upload Swing</span>
            </button>
            <button
              id="header-btn-new-session"
              onClick={() => handleNewSession()}
              className="px-3.5 py-1.5 bg-emerald-600/10 border border-emerald-500/40 text-emerald-400 text-xs rounded-lg hover:bg-emerald-600/20 font-mono font-semibold uppercase tracking-wider transition-colors"
            >
              NEW SESSION
            </button>
            <button
              id="header-btn-launch-shot"
              onClick={handleTriggerNewShot}
              className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-lg transition-all shadow-md shadow-emerald-500/20 active:scale-95 flex items-center gap-1.5"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>LAUNCH</span>
            </button>
          </div>
        </div>

        {/* Hidden input backing the main-page Upload Swing button */}
        <input
          ref={headerUploadInputRef}
          type="file"
          accept="video/mp4,video/webm,.mp4,.webm"
          className="hidden"
          onChange={handleHeaderUpload}
        />
      </header>

      {/* Main App Content Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 lg:p-6 flex flex-col gap-5">
        {/* Upload error banner (from the main-page Upload Swing button) */}
        {uploadError && (
          <div className="flex gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {uploadError}
          </div>
        )}

        {/* Environment controls — feed the physics integrator on next LAUNCH/preset */}
        <section id="env-controls" className="flex flex-wrap items-center gap-x-6 gap-y-2 bg-slate-900/40 border border-slate-800 rounded-xl px-4 py-2.5">
          <label className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
            <Wind className="w-3.5 h-3.5 text-emerald-400" />
            Wind {fmtSpeed(windSpeedMph, distanceUnit, 0)}
            <input
              id="env-wind-speed"
              type="range" min={0} max={distanceUnit === 'm' ? 48 : 30} step={1} value={speedValue(windSpeedMph, distanceUnit, 0)}
              onChange={(e) => applyDeliveryInputs({ windSpeedMph: displayToMph(Number(e.target.value), distanceUnit) }, 'entered')}
              className="w-28 accent-emerald-500"
            />
          </label>
          <label className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
            From
            <select
              id="env-wind-direction"
              value={windDirectionDeg}
              onChange={(e) => applyDeliveryInputs({ windDirectionDeg: Number(e.target.value) }, 'entered')}
              className="bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[11px] text-slate-200"
            >
              <option value={0}>Headwind (N)</option>
              <option value={45}>NE</option>
              <option value={90}>Right (E)</option>
              <option value={135}>SE</option>
              <option value={180}>Tailwind (S)</option>
              <option value={225}>SW</option>
              <option value={270}>Left (W)</option>
              <option value={315}>NW</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
            <Thermometer className="w-3.5 h-3.5 text-cyan-400" />
            {fmtTemp(tempF, distanceUnit)}
            <input
              id="env-temp"
              type="range" min={distanceUnit === 'm' ? 4 : 40} max={distanceUnit === 'm' ? 38 : 100} step={1} value={tempValue(tempF, distanceUnit, 0)}
              onChange={(e) => applyDeliveryInputs({ tempF: displayToFahrenheit(Number(e.target.value), distanceUnit) }, 'entered')}
              className="w-28 accent-cyan-400"
            />
          </label>
          <span className="text-[10px] font-mono text-slate-600">Live parameters: wind = relative airflow, temp = air density in the physics model · flight is always simulated</span>
        </section>

        {/* TOP SECTION: Visualizer Stage & Playback Controls */}
        <section className="flex flex-col gap-3">
          {/* Stage View Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center bg-slate-950/80 p-1 rounded-xl border border-slate-800">
              <button
                id="tab-view-3d"
                onClick={() => setActiveMainTab('3d')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  activeMainTab === '3d'
                    ? 'bg-emerald-500 text-slate-950 shadow-md font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Tv className="w-3.5 h-3.5" />
                3D Fairway
              </button>
              <button
                id="tab-view-elevation"
                onClick={() => setActiveMainTab('elevation')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  activeMainTab === 'elevation'
                    ? 'bg-emerald-500 text-slate-950 shadow-md font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                2D Elevation
              </button>
              <button
                id="tab-view-topdown"
                onClick={() => setActiveMainTab('topdown')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  activeMainTab === 'topdown'
                    ? 'bg-emerald-500 text-slate-950 shadow-md font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                Top-Down Map
              </button>
              <button
                id="tab-view-split"
                onClick={() => setActiveMainTab('split')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  activeMainTab === 'split'
                    ? 'bg-emerald-500 text-slate-950 shadow-md font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Multi-Angle
              </button>
              <button
                id="tab-view-webcam"
                onClick={() => setActiveMainTab('webcam')}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  activeMainTab === 'webcam'
                    ? 'bg-emerald-500 text-slate-950 shadow-md font-bold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                Live Camera AR
              </button>
            </div>

            {/* Quick Summary Pill */}
            <div className="flex items-center gap-3 text-xs font-mono bg-slate-900/40 px-3.5 py-1.5 rounded-lg border border-slate-800">
              <span className="text-[10px] text-slate-500 uppercase tracking-wider">Carry:</span>
              <span className="font-bold text-emerald-400">{isCleared ? '—' : fmtDist(currentShot.carryDistance, distanceUnit)}</span>
              <span className="text-slate-600">|</span>
              <span className="text-[10px] text-slate-500 uppercase tracking-wider">Apex:</span>
              <span className="font-bold text-white">{isCleared ? '—' : fmtHeightFt(currentShot.apexHeight, distanceUnit)}</span>
              <span className="text-slate-600">|</span>
              <span className="font-bold text-emerald-400/90">{isCleared ? '—' : currentShot.curveType}</span>
              <span
                className={`text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded border ${
                  shotProvenance === 'cleared'
                    ? 'border-slate-600 text-slate-400 bg-slate-800/60'
                    : shotProvenance === 'demo'
                      ? 'border-amber-500/50 text-amber-300 bg-amber-500/10'
                      : shotProvenance === 'video-estimate'
                        ? 'border-emerald-500/50 text-emerald-300 bg-emerald-500/10'
                        : 'border-sky-500/40 text-sky-300 bg-sky-500/10'
                }`}
                title="Flight numbers are ALWAYS simulated (physics model) — pose video cannot measure clubhead/ball speed. Entered = your slider inputs; Video-estimated = club reference speed scaled by measured backswing/downswing tempo; Cleared = no shot yet."
              >
                {shotProvenance === 'cleared'
                  ? 'No shot yet'
                  : shotProvenance === 'demo'
                    ? 'Demo preset · simulated'
                    : shotProvenance === 'video-estimate'
                      ? 'Video-estimated · simulated'
                      : shotProvenance === 'preset'
                        ? 'Preset · simulated'
                        : 'Entered inputs · simulated'}
              </span>
            </div>
          </div>

          {/* Dynamic Viewport Container */}
          <div className="w-full">
            {isCleared && activeMainTab !== 'webcam' && (
              <div className="w-full h-[420px] flex flex-col items-center justify-center gap-3 bg-slate-950/80 rounded-xl border border-slate-800 text-center px-6">
                <p className="text-sm font-bold text-white font-mono uppercase tracking-widest">No shot data</p>
                <p className="text-xs text-slate-400 max-w-md">
                  Metrics are blank until a shot exists. Upload a swing video to analyse it, or launch a simulated
                  flight from entered inputs — flight numbers are always simulated, never measured from video.
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => headerUploadInputRef.current?.click()}
                    className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs font-mono rounded-lg"
                  >
                    UPLOAD SWING
                  </button>
                  <button
                    onClick={handleTriggerNewShot}
                    className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs font-mono rounded-lg"
                  >
                    LAUNCH SIMULATED FLIGHT
                  </button>
                </div>
              </div>
            )}

            {!isCleared && activeMainTab === '3d' && (
              <Suspense fallback={Fairway3DFallback}>
              <Fairway3DTracer
                shot={currentShot}
                theme={selectedTheme}
                progress={progress}
                secondaryShot={comparisonShot}
                secondaryTheme={comparisonTheme}
              />
              </Suspense>
            )}

            {!isCleared && activeMainTab === 'elevation' && (
              <ElevationProfile2D
                shot={currentShot}
                theme={selectedTheme}
                progress={progress}
                secondaryShot={comparisonShot}
                secondaryTheme={comparisonTheme}
              />
            )}

            {!isCleared && activeMainTab === 'topdown' && (
              <div className="max-w-2xl mx-auto">
                <TopDownFlightMap
                  shot={currentShot}
                  theme={selectedTheme}
                  progress={progress}
                  secondaryShot={comparisonShot}
                  secondaryTheme={comparisonTheme}
                />
              </div>
            )}

            {!isCleared && activeMainTab === 'split' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-7">
                  <Suspense fallback={Fairway3DFallback}>
                  <Fairway3DTracer
                    shot={currentShot}
                    theme={selectedTheme}
                    progress={progress}
                    secondaryShot={comparisonShot}
                    secondaryTheme={comparisonTheme}
                  />
                  </Suspense>
                </div>
                <div className="lg:col-span-5 flex flex-col gap-4">
                  <ElevationProfile2D
                    shot={currentShot}
                    theme={selectedTheme}
                    progress={progress}
                    secondaryShot={comparisonShot}
                    secondaryTheme={comparisonTheme}
                  />
                  <TopDownFlightMap
                    shot={currentShot}
                    theme={selectedTheme}
                    progress={progress}
                    secondaryShot={comparisonShot}
                    secondaryTheme={comparisonTheme}
                  />
                </div>
              </div>
            )}

            {activeMainTab === 'webcam' && (
              <WebcamSwingRecorder
                key={sessionResetId}
                shot={currentShot}
                theme={selectedTheme}
                externalUpload={externalUpload}
                restoredSession={restoredSession}
                onSynthesizeTracer={handleTriggerNewShot}
                onAnalysisComplete={handleAnalysisComplete}
                analysisClub={selectedClub}
                onAnalysisClubChange={handleClubChange}
                tracerEnabled={!isCleared}
              />
            )}
          </div>

          {/* Universal Playback Controls (hidden while cleared — no flight) */}
          {!isCleared && (
          <PlaybackControls
            shot={currentShot}
            progress={progress}
            isPlaying={isPlaying}
            playbackSpeed={playbackSpeed}
            isLooping={isLooping}
            selectedTheme={selectedTheme}
            onTogglePlay={() => setIsPlaying(!isPlaying)}
            onReset={() => {
              setIsPlaying(false);
              setProgress(0.0);
            }}
            onScrub={(val) => {
              setIsPlaying(false);
              setProgress(val);
            }}
            onSpeedChange={(spd) => setPlaybackSpeed(spd)}
            onToggleLoop={() => setIsLooping(!isLooping)}
            onThemeChange={(thm) => setSelectedTheme(thm)}
          />
          )}
        </section>

        {/* BOTTOM SECTION: Telemetry, Biomechanics, Dispersion, and AI Coach */}
        <section className="flex flex-col gap-4">
          {/* Sub Navigation Bar */}
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                id="subtab-telemetry"
                onClick={() => setActiveSubTab('telemetry')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all ${
                  activeSubTab === 'telemetry'
                    ? 'bg-slate-900 text-emerald-400 border border-emerald-500/40 shadow-sm'
                    : 'text-slate-500 hover:text-slate-300 border border-transparent'
                }`}
              >
                Telemetry & Aerodynamics
              </button>
              <button
                id="subtab-biomechanics"
                onClick={() => setActiveSubTab('biomechanics')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all ${
                  activeSubTab === 'biomechanics'
                    ? 'bg-slate-900 text-emerald-400 border border-emerald-500/40 shadow-sm'
                    : 'text-slate-500 hover:text-slate-300 border border-transparent'
                }`}
              >
                Swing Biomechanics
              </button>
              <button
                id="subtab-dispersion"
                onClick={() => setActiveSubTab('dispersion')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all ${
                  activeSubTab === 'dispersion'
                    ? 'bg-slate-900 text-emerald-400 border border-emerald-500/40 shadow-sm'
                    : 'text-slate-500 hover:text-slate-300 border border-transparent'
                }`}
              >
                Dispersion & Matrix
              </button>
              <button
                id="subtab-ai"
                onClick={() => setActiveSubTab('ai')}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all ${
                  activeSubTab === 'ai'
                    ? 'bg-slate-900 text-emerald-400 border border-emerald-500/40 shadow-sm'
                    : 'text-slate-500 hover:text-slate-300 border border-transparent'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                Local Coach
              </button>
              <button
                id="subtab-history"
                onClick={() => setActiveSubTab('history')}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all ${
                  activeSubTab === 'history'
                    ? 'bg-slate-900 text-emerald-400 border border-emerald-500/40 shadow-sm'
                    : 'text-slate-500 hover:text-slate-300 border border-transparent'
                }`}
              >
                <History className="w-3.5 h-3.5 text-slate-400" />
                Session History
              </button>
            </div>
          </div>

          {/* Sub-Tab View Content */}
          <div className="w-full">
            {isCleared && activeSubTab !== 'history' && (
              <div className="rounded-xl border border-slate-800 bg-slate-900/40 px-5 py-8 text-center">
                <p className="text-sm font-bold text-white font-mono uppercase tracking-widest">No shot data</p>
                <p className="text-xs text-slate-400 mt-2 max-w-lg mx-auto">
                  All flight metrics are cleared. Ball speed, smash factor, launch, spin and carry are always
                  <strong className="text-slate-200"> simulated</strong> (physics model from entered or
                  video-estimated inputs) — they are never measured from video. Upload and analyse a swing, pick a
                  preset, or press LAUNCH to generate a simulated shot.
                </p>
                <button
                  onClick={handleTriggerNewShot}
                  className="mt-4 px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs font-mono rounded-lg"
                >
                  LAUNCH SIMULATED FLIGHT
                </button>
              </div>
            )}

            {!isCleared && activeSubTab === 'telemetry' && (
              <TelemetryDashboard
                shot={currentShot}
                selectedClub={selectedClub}
                clubheadSpeed={clubheadSpeed}
                attackAngle={attackAngle}
                swingPath={swingPath}
                faceAngle={faceAngle}
                onClubChange={handleClubChange}
                onSpeedChange={(v) => applyDeliveryInputs({ clubheadSpeed: v }, 'entered')}
                onAttackAngleChange={(v) => applyDeliveryInputs({ attackAngle: v }, 'entered')}
                onSwingPathChange={(v) => applyDeliveryInputs({ swingPath: v }, 'entered')}
                onFaceAngleChange={(v) => applyDeliveryInputs({ faceAngle: v }, 'entered')}
                onPresetSelect={handlePresetSelect}
                onTriggerNewShot={handleTriggerNewShot}
              />
            )}

            {!isCleared && activeSubTab === 'biomechanics' && (
              <BiomechanicsKinematics shot={currentShot} analysis={latestSwingAnalysis} />
            )}

            {!isCleared && activeSubTab === 'dispersion' && (
              <DispersionClubMatrix
                currentShot={currentShot}
                shotHistory={shotHistory}
                onSelectClub={(club) => {
                  handleClubChange(club);
                  setActiveSubTab('telemetry');
                }}
                onSetComparisonShots={(shotA, shotB) => {
                  setCurrentShot(shotA);
                  setComparisonShot(shotB);
                }}
              />
            )}

            {!isCleared && activeSubTab === 'ai' && <LocalCoach shot={currentShot} poseAnalysis={latestSwingAnalysis} />}

            {activeSubTab === 'history' && (
              <SessionHistoryPanel onReopenSession={handleReopenSession} />
            )}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800 bg-slate-900/50 py-4 px-6 text-center text-xs text-slate-500 font-mono">
        SwingSight Web • Broadcast Launch Monitor & Biomechanical Analysis Engine
      </footer>
    </div>
    </DistanceUnitContext.Provider>
  );
}
