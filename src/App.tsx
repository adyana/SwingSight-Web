import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GOLF_CLUBS, SHOT_PRESETS, TRACER_THEMES } from './data/golfClubs';
import { ShotTelemetry, ClubSpec, ShotPreset, TracerThemeConfig } from './types/golf';
import type { SwingAnalysisResult } from './types/swingAnalysis';
import { calculateShotFlight } from './utils/physics';
import { validateVideoFile } from './utils/uploadValidation';

// Components
import { Fairway3DTracer } from './components/tracer/Fairway3DTracer';
import { ElevationProfile2D } from './components/tracer/ElevationProfile2D';
import { TopDownFlightMap } from './components/tracer/TopDownFlightMap';
import { PlaybackControls } from './components/tracer/PlaybackControls';
import { TelemetryDashboard } from './components/telemetry/TelemetryDashboard';
import { BiomechanicsKinematics } from './components/biomechanics/BiomechanicsKinematics';
import { WebcamSwingRecorder } from './components/recorder/WebcamSwingRecorder';
import { DispersionClubMatrix } from './components/dispersion/DispersionClubMatrix';
import { GeminiAiCoach } from './components/ai/GeminiAiCoach';
import { SessionHistoryPanel } from './components/session/SessionHistoryPanel';
import { History } from 'lucide-react';

import {
  Activity,
  AlertCircle,
  Compass,
  Layers,
  Sparkles,
  Target,
  Tv,
  Camera,
  Maximize2,
  Minimize2,
  Wind,
  Thermometer,
  Zap,
  Play,
  RotateCcw,
  Upload,
} from 'lucide-react';

export default function App() {
  // Current Club & Physics Delivery Settings
  const [selectedClub, setSelectedClub] = useState<ClubSpec>(GOLF_CLUBS[0]); // Driver
  const [clubheadSpeed, setClubheadSpeed] = useState<number>(114.0);
  const [attackAngle, setAttackAngle] = useState<number>(3.0);
  const [swingPath, setSwingPath] = useState<number>(2.5);
  const [faceAngle, setFaceAngle] = useState<number>(1.0);

  // Environmental conditions
  const [windSpeedMph, setWindSpeedMph] = useState<number>(5.0);
  const [windDirectionDeg, setWindDirectionDeg] = useState<number>(45.0);
  const [tempF, setTempF] = useState<number>(72.0);

  // Tracer Theme
  const [selectedTheme, setSelectedTheme] = useState<TracerThemeConfig>(TRACER_THEMES[0]); // Tour Emerald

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
  const [comparisonTheme, setComparisonTheme] = useState<TracerThemeConfig>(TRACER_THEMES[4]); // Tour Violet/Pink
  const [latestSwingAnalysis, setLatestSwingAnalysis] = useState<SwingAnalysisResult | null>(null);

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
      windSpeedMph: 5.0,
      windDirectionDeg: 45.0,
      tempF: 72.0,
      shotName: 'PGA Power Draw #1',
    });
  });

  // Shot History Log for Dispersion & Matrix
  const [shotHistory, setShotHistory] = useState<ShotTelemetry[]>([
    currentShot,
    calculateShotFlight({
      club: GOLF_CLUBS[0],
      clubheadSpeed: 112.5,
      attackAngle: 2.2,
      swingPath: -2.0,
      faceAngle: -0.5,
      windSpeedMph: 5.0,
      windDirectionDeg: 45.0,
      tempF: 72.0,
      shotName: 'Controlled Power Fade #2',
    }),
    calculateShotFlight({
      club: GOLF_CLUBS[4], // 7 Iron
      clubheadSpeed: 92.0,
      attackAngle: -4.0,
      swingPath: 1.5,
      faceAngle: 0.5,
      windSpeedMph: 5.0,
      windDirectionDeg: 45.0,
      tempF: 72.0,
      shotName: 'Dart 7-Iron Pin Hunter #3',
    }),
  ]);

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

  // When pose analysis completes, fold the measured metrics into the live shot
  // so the telemetry / biomechanics displays reflect what was actually analyzed.
  const handleAnalysisComplete = useCallback((analysis: SwingAnalysisResult) => {
    setLatestSwingAnalysis(analysis);

    setCurrentShot((prev) => {
      const m = analysis.metrics;
      // Only overwrite biomechanics fields the video pose model actually measured.
      const biomechanics = { ...prev.biomechanics };
      if (m.spineAngleEstimate != null) biomechanics.addressSpine = m.spineAngleEstimate;
      if (m.tempoRatio != null) biomechanics.tempoRatio = m.tempoRatio;
      if (m.backswingTimeSec != null) biomechanics.backswingTimeSec = m.backswingTimeSec;
      if (m.downswingTimeSec != null) biomechanics.downswingTimeSec = m.downswingTimeSec;

      return {
        ...prev,
        biomechanics,
        shotName: `${prev.club.name} · Video Analyzed Swing`,
      };
    });
  }, []);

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

  // Handle Club Change
  const handleClubChange = (club: ClubSpec) => {
    setSelectedClub(club);
    setClubheadSpeed(club.defaultSpeed);
    setAttackAngle(club.defaultAttackAngle);
  };

  return (
    <div className="min-h-screen bg-[#0A0C10] text-slate-200 flex flex-col font-sans selection:bg-emerald-500 selection:text-slate-950">
      {/* Sleek Header Bar */}
      <header className="h-16 border-b border-slate-800 flex items-center justify-between px-4 lg:px-8 bg-slate-900/50 backdrop-blur-md sticky top-0 z-50">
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
                AERO-TRACER <span className="text-emerald-400 font-mono text-xs ml-1">v4.2</span>
              </h1>
            </div>
            <p className="text-[10px] text-slate-500 uppercase tracking-widest font-mono">
              Elite Performance Analysis
            </p>
          </div>
        </div>

        {/* Center Environmental Badges */}
        <div className="hidden md:flex items-center gap-3">
          <div className="flex items-center gap-1.5 bg-slate-950/60 px-3 py-1.5 rounded-lg border border-slate-800 text-xs font-mono text-slate-300">
            <Wind className="w-3.5 h-3.5 text-emerald-400" />
            <span>{windSpeedMph} mph NE</span>
          </div>
          <div className="flex items-center gap-1.5 bg-slate-950/60 px-3 py-1.5 rounded-lg border border-slate-800 text-xs font-mono text-slate-300">
            <Thermometer className="w-3.5 h-3.5 text-cyan-400" />
            <span>{tempF}°F (350 ft)</span>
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
          <div className="flex items-center gap-2.5">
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
              onClick={() => {
                setShotHistory([currentShot]);
                setProgress(0);
              }}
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
              <span className="font-bold text-emerald-400">{currentShot.carryDistance} yds</span>
              <span className="text-slate-600">|</span>
              <span className="text-[10px] text-slate-500 uppercase tracking-wider">Apex:</span>
              <span className="font-bold text-white">{currentShot.apexHeight} ft</span>
              <span className="text-slate-600">|</span>
              <span className="font-bold text-emerald-400/90">{currentShot.curveType}</span>
            </div>
          </div>

          {/* Dynamic Viewport Container */}
          <div className="w-full">
            {activeMainTab === '3d' && (
              <Fairway3DTracer
                shot={currentShot}
                theme={selectedTheme}
                progress={progress}
                isPlaying={isPlaying}
                secondaryShot={comparisonShot}
                secondaryTheme={comparisonTheme}
              />
            )}

            {activeMainTab === 'elevation' && (
              <ElevationProfile2D
                shot={currentShot}
                theme={selectedTheme}
                progress={progress}
                secondaryShot={comparisonShot}
                secondaryTheme={comparisonTheme}
              />
            )}

            {activeMainTab === 'topdown' && (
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

            {activeMainTab === 'split' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-7">
                  <Fairway3DTracer
                    shot={currentShot}
                    theme={selectedTheme}
                    progress={progress}
                    isPlaying={isPlaying}
                    secondaryShot={comparisonShot}
                    secondaryTheme={comparisonTheme}
                  />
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
                shot={currentShot}
                theme={selectedTheme}
                externalUpload={externalUpload}
                onSynthesizeTracer={handleTriggerNewShot}
                onAnalysisComplete={handleAnalysisComplete}
              />
            )}
          </div>

          {/* Universal Playback Controls */}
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
                Gemini AI Pro Coach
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
            {activeSubTab === 'telemetry' && (
              <TelemetryDashboard
                shot={currentShot}
                selectedClub={selectedClub}
                clubheadSpeed={clubheadSpeed}
                attackAngle={attackAngle}
                swingPath={swingPath}
                faceAngle={faceAngle}
                onClubChange={handleClubChange}
                onSpeedChange={setClubheadSpeed}
                onAttackAngleChange={setAttackAngle}
                onSwingPathChange={setSwingPath}
                onFaceAngleChange={setFaceAngle}
                onPresetSelect={handlePresetSelect}
                onTriggerNewShot={handleTriggerNewShot}
              />
            )}

            {activeSubTab === 'biomechanics' && (
              <BiomechanicsKinematics shot={currentShot} analysis={latestSwingAnalysis} />
            )}

            {activeSubTab === 'dispersion' && (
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
                onClearHistory={() => setShotHistory([currentShot])}
              />
            )}

            {activeSubTab === 'ai' && <GeminiAiCoach shot={currentShot} poseAnalysis={latestSwingAnalysis} />}

            {activeSubTab === 'history' && (
              <SessionHistoryPanel
                onReopenSession={(analysis) => {
                  setLatestSwingAnalysis(analysis);
                  setActiveMainTab('webcam');
                  setActiveSubTab('biomechanics');
                }}
              />
            )}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800 bg-slate-900/50 py-4 px-6 text-center text-xs text-slate-500 font-mono">
        Apex Tour Tracer 3D • Broadcast Launch Monitor & Biomechanical Analysis Engine
      </footer>
    </div>
  );
}
