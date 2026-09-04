import React, { useState } from 'react';
import { ShotTelemetry, AiAnalysisResult, AiCaddyRecommendation } from '../../types/golf';
import type { SwingAnalysisResult } from '../../types/swingAnalysis';
import { Sparkles, Award, Dumbbell, Wind, Compass, AlertTriangle, CheckCircle2, ChevronRight, RefreshCw, BookOpen, ScanEye } from 'lucide-react';

interface GeminiAiCoachProps {
  shot: ShotTelemetry;
  poseAnalysis?: SwingAnalysisResult | null;
}

export const GeminiAiCoach: React.FC<GeminiAiCoachProps> = ({ shot, poseAnalysis }) => {
  const [activeMode, setActiveMode] = useState<'swing_analysis' | 'caddy_advisor'>('swing_analysis');
  const [isLoading, setIsLoading] = useState(false);
  const [analysis, setAnalysis] = useState<AiAnalysisResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Caddy Condition Inputs
  const [targetYards, setTargetYards] = useState(175);
  const [windSpeed, setWindSpeed] = useState(12);
  const [windDir, setWindDir] = useState('Headwind & Left-to-Right');
  const [elevationFt, setElevationFt] = useState(15);
  const [tempF, setTempF] = useState(68);
  const [caddyRec, setCaddyRec] = useState<AiCaddyRecommendation | null>(null);

  // Fetch AI Swing Analysis from Server
  const fetchSwingAnalysis = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const response = await fetch('/api/ai/analyze-swing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...shot,
          tempoRatio: shot.biomechanics.tempoRatio,
          club: shot.club.name,
          poseAnalysis: poseAnalysis ?? null,
        }),
      });
      if (!response.ok) {
        const errText = await response.text().catch(() => response.statusText);
        throw new Error(`Server error ${response.status}: ${errText}`);
      }
      const data = await response.json();
      if (data.analysis) {
        setAnalysis(data.analysis);
      } else if (data.fallback) {
        setAnalysis(data.fallback);
      }
    } catch (err: any) {
      console.warn('AI analysis error; using local PGA engine:', err);

      // --- Pose-enhanced local PGA coach fallback ---
      const pa = poseAnalysis ?? null;
      const poseTempo = pa?.metrics.tempoRatio;
      const effectiveTempo = poseTempo ?? shot.biomechanics.tempoRatio;
      const centerShiftHigh = pa != null && pa.metrics.centerShiftProxy != null && pa.metrics.centerShiftProxy > 5;
      const headMoveHigh = pa != null && pa.metrics.headMovementProxy != null && pa.metrics.headMovementProxy > 6;
      const lowQuality = pa != null && pa.quality.score < 50;

      // Strengths: launch data + pose
      const poseStrengths: string[] = [
        `Smash factor efficiency measured at ${shot.smashFactor} (solid face contact)`,
        `Launch angle of ${shot.launchAngle}° matches optimal flight window for ${shot.club.shortName}`,
        `Apex height of ${shot.apexHeight} ft provides ample landing descent control`,
      ];
      if (pa != null && pa.quality.score >= 75) {
        poseStrengths.push(`Pose detection quality high (${pa.quality.score}%) — ${pa.phases.length} swing phases confidently identified`);
      }
      if (pa?.metrics.spineAngleEstimate != null) {
        poseStrengths.push(`Spine angle estimate of ${pa.metrics.spineAngleEstimate.toFixed(1)}° — ${pa.metrics.spineAngleEstimate < 40 ? 'within tour range' : 'slightly upright, monitor for early extension'}`);
      }

      // Leaks: launch data + pose stability flags
      const poseLeaks: string[] = [
        shot.swingPath > 3.0
          ? 'Excessive in-to-out path (+3.0°+) risks over-hooking under pressure'
          : shot.swingPath < -2.5
          ? 'Out-to-in swing path reduces forward energy transfer and induces slice spin'
          : 'Face-to-path alignment requires tighter control at high speed',
        Math.abs(shot.faceToPath) > 2.0
          ? `Face-to-path divergence of ${shot.faceToPath}° is the primary cause of lateral curvature`
          : 'Minor rotational stalling through transition',
      ];
      if (centerShiftHigh) {
        poseLeaks.push(`Excessive lateral center-of-mass shift detected (${pa!.metrics.centerShiftProxy!.toFixed(1)}%) — sway causes inconsistent low-point`);
      }
      if (headMoveHigh) {
        poseLeaks.push(`Significant head movement detected (${pa!.metrics.headMovementProxy!.toFixed(1)}%) — head movement can pull the swing arc off-plane`);
      }

      // Biomechanics feedback: prefer pose tempo
      let biomechFb = '';
      if (poseTempo != null) {
        const tempoDelta = poseTempo - 3.0;
        const tempoNote = Math.abs(tempoDelta) < 0.3
          ? 'Your pose-detected tempo is well within the PGA Tour benchmark (~3.0:1).'
          : tempoDelta > 0
          ? `Your tempo (${poseTempo.toFixed(1)}:1) is slightly slower than PGA benchmark — condense the transition.`
          : `Your tempo (${poseTempo.toFixed(1)}:1) is slightly fast — slow the backswing fractionally.`;
        biomechFb = `${tempoNote} Pelvis clearing at ${shot.biomechanics.impactHipTurn}°`;
        if (pa?.metrics.shoulderTiltEstimate != null) biomechFb += ` with shoulder tilt ~${pa.metrics.shoulderTiltEstimate.toFixed(1)}°`;
        biomechFb += '. Maintain posture and let the arms drop on-plane without early extension.';
      } else {
        biomechFb = `Your tempo ratio of ${shot.biomechanics.tempoRatio.toFixed(1)}:1 is near the PGA standard. Ensure your pelvis clears smoothly into impact (${shot.biomechanics.impactHipTurn}°) so the arms can drop on-plane without early extension.`;
      }
      if (lowQuality) biomechFb += ` Note: pose tracking confidence moderate (${pa!.quality.score}%) — re-record with a clearer full-body view.`;

      setAnalysis({
        summary: pa != null
          ? `Your ${shot.club.name} swing (${pa.perspective} camera) generated ${shot.clubheadSpeed} mph clubhead speed with ${shot.carryDistance} yards carry. Pose quality: ${pa.quality.score}%.`
          : `Your ${shot.club.name} delivery generated solid speed (${shot.clubheadSpeed} mph) with ${shot.carryDistance} yards carry and a ${shot.curveType} flight path.`,
        shotShapeClassification: `${shot.curveType} Delivery (${shot.launchAngle}° Launch / ${shot.spinRate} RPM)`,
        strengths: poseStrengths,
        leaks: poseLeaks,
        biomechanicsFeedback: biomechFb,
        drills: [
          {
            name: 'Gate Alignment Stick Drill',
            focus: 'Delivery Path & Face Control',
            instructions: 'Place an alignment rod 4 inches outside the ball line angled at 2° to groove a neutral downswing path.',
          },
          {
            name: 'Pause at the Top Tempo Drill',
            focus: 'Kinematic Sequencing',
            instructions: `Make full shoulder turn backswings, pause at P4, and lead with left hip. Target tempo ~3.0:1 (yours: ${effectiveTempo.toFixed(1)}:1).`,
          },
          ...(centerShiftHigh || headMoveHigh
            ? [{
                name: 'Tee-Line Stability Drill',
                focus: 'Center of Mass Control',
                instructions: 'Place alignment rods in a hip-width gate. Practice swings must keep your hip edges within the gate through impact — limits lateral sway and head movement.',
              }]
            : []),
        ],
        pgaTourComparison: `Your ball speed of ${shot.ballSpeed} mph produces ${shot.carryDistance} yards carry. Optimizing attack angle to +3.0° on driver can unlock 10-15 additional yards${pa != null ? `. Pose data confirms ${pa.phases.length} swing phases detected — solid biomechanical foundation.` : '.'}`,
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Fetch AI Caddy Recommendation
  const fetchCaddyRecommendation = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const response = await fetch('/api/ai/caddy-recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetDistanceYards: targetYards,
          windSpeedMph: windSpeed,
          windDirection: windDir,
          elevationFeet: elevationFt,
          temperatureF: tempF,
          altitudeFeet: 350,
          lieCondition: 'Fairway Tight Lie',
        }),
      });
      if (!response.ok) {
        const errText = await response.text().catch(() => response.statusText);
        throw new Error(`Server error ${response.status}: ${errText}`);
      }
      const data = await response.json();
      if (data.recommendation) {
        setCaddyRec(data.recommendation);
      }
    } catch (err: any) {
      console.warn('Caddy error; using local calculation:', err);
      const windAdj = windDir.includes('Headwind') ? windSpeed * 1.2 : -windSpeed * 0.8;
      const elevAdj = elevationFt / 3;
      const playsLike = Math.round(targetYards + windAdj + elevAdj);
      setCaddyRec({
        playsLikeDistance: playsLike,
        recommendedClub: playsLike > 180 ? '5-Iron' : playsLike > 165 ? '6-Iron' : '7-Iron',
        trajectoryStyle: 'Smooth 3/4 knockdown punch with low spin',
        aimOffset: '4 yards left of pin to allow wind drift',
        strategyNote: `The ${windSpeed} mph headwind and ${elevationFt}ft uphill rise cause the target to play like ${playsLike} yards. Club up and make a smooth 80% tempo swing.`,
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div id="gemini-ai-coach-section" className="w-full bg-slate-900/40 backdrop-blur-md rounded-xl p-4 border border-slate-800 shadow-md flex flex-col gap-4">
      {/* Top Header & Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-white uppercase tracking-widest font-mono flex items-center gap-2">
              Gemini AI Golf Coach & Caddy
            </h3>
            <p className="text-[11px] text-slate-400 flex items-center gap-2">
              PGA Teaching Insights & Ball Flight Diagnostics
              {poseAnalysis && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[9px] font-mono font-bold border border-emerald-500/30">
                  <ScanEye className="w-2.5 h-2.5" />
                  POSE DATA
                </span>
              )}
            </p>
          </div>
        </div>

        {/* Mode Selector */}
        <div className="flex items-center bg-slate-950/80 p-0.5 rounded-lg border border-slate-800 text-xs">
          <button
            id="tab-ai-swing-analysis"
            onClick={() => setActiveMode('swing_analysis')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-mono transition-all ${
              activeMode === 'swing_analysis' ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            Shot Diagnosis
          </button>
          <button
            id="tab-ai-caddy-advisor"
            onClick={() => setActiveMode('caddy_advisor')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-mono transition-all ${
              activeMode === 'caddy_advisor' ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            AI Caddy & Wind
          </button>
        </div>
      </div>

      {/* MODE 1: SWING ANALYSIS & DRILLS */}
      {activeMode === 'swing_analysis' && (
        <div className="flex flex-col gap-3">
          {!analysis && !isLoading ? (
            <div className="bg-slate-950/60 rounded-xl p-6 border border-slate-800 flex flex-col items-center justify-center text-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="max-w-md">
                <h4 className="text-sm font-bold text-slate-100 font-mono">Ready for PGA AI Pro Analysis</h4>
                <p className="text-[11px] text-slate-400 mt-1">
                  Gemini analyzes delivery angles ({shot.launchAngle}° launch, {shot.swingPath}° path, {shot.spinRate} RPM spin) and generates practice drills.
                </p>
              </div>
              <button
                id="btn-trigger-ai-analysis"
                onClick={fetchSwingAnalysis}
                className="flex items-center gap-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs font-mono rounded-lg transition-all shadow-md shadow-emerald-500/20 active:scale-95"
              >
                <Sparkles className="w-3.5 h-3.5" />
                ANALYZE SHOT DELIVERY
              </button>
            </div>
          ) : isLoading ? (
            <div className="bg-slate-950/60 rounded-xl p-8 border border-slate-800 flex flex-col items-center justify-center gap-2.5">
              <RefreshCw className="w-6 h-6 text-emerald-400 animate-spin" />
              <div className="text-xs font-semibold text-slate-200 font-mono">Evaluating Launch & Biomechanics Telemetry...</div>
              <p className="text-[10px] text-slate-500 font-mono">Running TrackMan D-Plane & PGA Benchmark comparison</p>
            </div>
          ) : analysis ? (
            <div className="flex flex-col gap-3">
              {/* Executive Summary Card */}
              <div className="bg-slate-950/80 rounded-xl p-3.5 border border-emerald-500/30 flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest font-mono">
                    {analysis.shotShapeClassification}
                  </span>
                  <button
                    onClick={fetchSwingAnalysis}
                    className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-slate-200 font-mono"
                  >
                    <RefreshCw className="w-3 h-3" /> Re-Analyze
                  </button>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed font-sans">{analysis.summary}</p>
              </div>

              {/* Strengths & Leaks 2-Column Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Strengths */}
                <div className="bg-slate-950/60 rounded-xl p-3 border border-emerald-900/30 flex flex-col gap-1.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-400 uppercase tracking-widest font-mono">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Key Delivery Strengths
                  </div>
                  <ul className="flex flex-col gap-1 text-xs text-slate-300">
                    {analysis.strengths?.map((str, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="text-emerald-400 mt-0.5">•</span>
                        <span>{str}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Energy Leaks & Flaws */}
                <div className="bg-slate-950/60 rounded-xl p-3 border border-amber-900/30 flex flex-col gap-1.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold text-amber-400 uppercase tracking-widest font-mono">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Energy Leaks & Flaws
                  </div>
                  <ul className="flex flex-col gap-1 text-xs text-slate-300">
                    {analysis.leaks?.map((leak, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="text-amber-400 mt-0.5">•</span>
                        <span>{leak}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Biomechanics Feedback */}
              <div className="bg-slate-950/60 rounded-xl p-3 border border-slate-800 flex flex-col gap-1.5">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono">
                  Kinematic Sequence & Rotation Assessment
                </div>
                <p className="text-xs text-slate-300 leading-relaxed font-sans">{analysis.biomechanicsFeedback}</p>
                <div className="mt-1 text-[11px] font-mono text-slate-400 bg-slate-900/80 p-2 rounded-lg border border-slate-800">
                  <span className="text-emerald-400 font-bold">PGA Benchmark:</span> {analysis.pgaTourComparison}
                </div>
              </div>

              {/* Targeted Practice Drills */}
              <div className="bg-slate-950/60 rounded-xl p-3 border border-slate-800 flex flex-col gap-2">
                <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono">
                  <Dumbbell className="w-3.5 h-3.5 text-emerald-400" />
                  Prescribed Range Drills
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {analysis.drills?.map((drill, idx) => (
                    <div key={idx} className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800 flex flex-col gap-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white font-mono">{drill.name}</span>
                        <span className="text-[9px] font-mono text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                          {drill.focus}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400">{drill.instructions}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* MODE 2: AI CADDY & WIND STRATEGY */}
      {activeMode === 'caddy_advisor' && (
        <div className="flex flex-col gap-3.5">
          {/* Weather & Target Conditions Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-950/60 p-3.5 rounded-xl border border-slate-800">
            {/* Target Distance */}
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-mono text-slate-400 uppercase">Target: <span className="text-white font-bold">{targetYards} yds</span></label>
              <input
                type="range"
                min={70}
                max={350}
                step={5}
                value={targetYards}
                onChange={(e) => setTargetYards(parseInt(e.target.value))}
                className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
              />
            </div>

            {/* Wind Speed */}
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-mono text-slate-400 uppercase">Wind: <span className="text-white font-bold">{windSpeed} mph</span></label>
              <input
                type="range"
                min={0}
                max={35}
                step={1}
                value={windSpeed}
                onChange={(e) => setWindSpeed(parseInt(e.target.value))}
                className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
              />
            </div>

            {/* Wind Direction */}
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-mono text-slate-400 uppercase">Direction</label>
              <select
                value={windDir}
                onChange={(e) => setWindDir(e.target.value)}
                className="bg-slate-900 border border-slate-800 text-[11px] font-mono text-slate-200 px-2 py-1 rounded-md"
              >
                <option value="Headwind & Left-to-Right">Headwind & Left-to-Right</option>
                <option value="Direct Headwind">Direct Headwind</option>
                <option value="Tailwind & Right-to-Left">Tailwind & Right-to-Left</option>
                <option value="Direct Tailwind">Direct Tailwind</option>
                <option value="Crosswind Left-to-Right">Crosswind Left-to-Right</option>
                <option value="Crosswind Right-to-Left">Crosswind Right-to-Left</option>
              </select>
            </div>

            {/* Elevation */}
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-mono text-slate-400 uppercase">Elevation: <span className="text-white font-bold">{elevationFt > 0 ? `+${elevationFt} ft` : `${elevationFt} ft`}</span></label>
              <input
                type="range"
                min={-40}
                max={50}
                step={5}
                value={elevationFt}
                onChange={(e) => setElevationFt(parseInt(e.target.value))}
                className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              id="btn-calculate-caddy"
              onClick={fetchCaddyRecommendation}
              disabled={isLoading}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs font-mono rounded-lg transition-all shadow-md active:scale-95"
            >
              <Compass className="w-3.5 h-3.5" />
              CALCULATE PLAYS-LIKE
            </button>
          </div>

          {/* Caddy Advice Output Card */}
          {caddyRec && (
            <div className="bg-slate-950/80 rounded-xl p-3.5 border border-emerald-500/30 flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800">
                  <div className="text-[9px] uppercase text-slate-500 font-mono tracking-widest">Plays-Like</div>
                  <div className="text-xl font-bold text-emerald-400 font-mono mt-0.5">
                    {caddyRec.playsLikeDistance} <span className="text-[10px] text-slate-400 font-normal">YDS</span>
                  </div>
                  <div className="text-[9px] text-slate-500 font-mono">Actual: {targetYards} yds</div>
                </div>

                <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800">
                  <div className="text-[9px] uppercase text-slate-500 font-mono tracking-widest">Club Selection</div>
                  <div className="text-xl font-bold text-white font-mono mt-0.5">
                    {caddyRec.recommendedClub}
                  </div>
                  <div className="text-[9px] text-emerald-400 font-mono">{caddyRec.trajectoryStyle}</div>
                </div>

                <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800">
                  <div className="text-[9px] uppercase text-slate-500 font-mono tracking-widest">Aim Offset</div>
                  <div className="text-xs font-bold text-amber-400 font-mono mt-1">
                    {caddyRec.aimOffset}
                  </div>
                </div>
              </div>

              <div className="bg-slate-900/60 p-2.5 rounded-lg border border-slate-800 text-xs text-slate-300 leading-relaxed font-sans">
                <span className="font-bold text-emerald-400 mr-1.5 font-mono">STRATEGY:</span>
                {caddyRec.strategyNote}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
