import React, { useState } from 'react';
import { ShotTelemetry, CoachAnalysisResult, CaddyRecommendation } from '../../types/golf';
import type { SwingAnalysisResult } from '../../types/swingAnalysis';
import { buildLocalAnalysis, buildCaddyRecommendation } from '../../utils/coachRules';
import { buildPracticePlan, isoDate, loadDoneDays, setDayDone } from '../../utils/practicePlan';
import { useDistanceUnit, distValue, heightValue, fmtDist, fmtSpeed, speedValue, displayToMph, unitToYards, FT_TO_M } from '../../utils/units';
import { Sparkles, Award, Dumbbell, Compass, AlertTriangle, CheckCircle2, RefreshCw, ScanEye } from 'lucide-react';

interface LocalCoachProps {
  shot: ShotTelemetry;
  poseAnalysis?: SwingAnalysisResult | null;
}

/**
 * Local rule-based coach (formerly the Gemini-backed coach).
 * All computation runs in-browser via coachRules.ts — no network calls,
 * no API keys. Pose-enhanced insights appear when a video analysis exists.
 */
export const LocalCoach: React.FC<LocalCoachProps> = ({ shot, poseAnalysis }) => {
  const distanceUnit = useDistanceUnit();
  const [activeMode, setActiveMode] = useState<'swing_analysis' | 'caddy_advisor'>('swing_analysis');
  const [analysis, setAnalysis] = useState<CoachAnalysisResult | null>(null);

  // Caddy Condition Inputs
  const [targetYards, setTargetYards] = useState(175);
  const [windSpeed, setWindSpeed] = useState(12);
  const [windDir, setWindDir] = useState('Headwind & Left-to-Right');
  const [elevationFt, setElevationFt] = useState(15);
  const [caddyRec, setCaddyRec] = useState<CaddyRecommendation | null>(null);
  const [doneDays, setDoneDays] = useState<Set<string>>(() => {
    try { return loadDoneDays(); } catch { return new Set(); }
  });

  const togglePlanDay = (date: string, done: boolean) => {
    setDoneDays(setDayDone(date, done));
  };

  const analyzeShot = () => {
    setAnalysis(buildLocalAnalysis(shot, poseAnalysis, distanceUnit));
  };

  const calculateCaddy = () => {
    setCaddyRec(buildCaddyRecommendation({
      targetDistanceYards: targetYards,
      windSpeedMph: windSpeed,
      windDirection: windDir,
      elevationFeet: elevationFt,
    }, distanceUnit));
  };

  return (
    <div id="local-coach-section" className="w-full bg-slate-900/40 backdrop-blur-md rounded-xl p-4 border border-slate-800 shadow-md flex flex-col gap-4">
      {/* Top Header & Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-white uppercase tracking-widest font-mono flex items-center gap-2">
              Local Coach &amp; Caddy
            </h3>
            <p className="text-[11px] text-slate-400 flex items-center gap-2">
              Rule-based insights — computed locally in your browser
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
            id="tab-coach-swing-analysis"
            onClick={() => setActiveMode('swing_analysis')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-mono transition-all ${
              activeMode === 'swing_analysis'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            Shot Diagnosis
          </button>
          <button
            id="tab-coach-caddy-advisor"
            onClick={() => setActiveMode('caddy_advisor')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-mono transition-all ${
              activeMode === 'caddy_advisor'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            Caddy &amp; Wind
          </button>
        </div>
      </div>

      {/* MODE 1: SWING ANALYSIS & DRILLS */}
      {activeMode === 'swing_analysis' && (
        <div className="flex flex-col gap-3">
          {!analysis ? (
            <div className="bg-slate-950/60 rounded-xl p-6 border border-slate-800 flex flex-col items-center justify-center text-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="max-w-md">
                <h4 className="text-sm font-bold text-slate-100 font-mono">Ready for Local Coach Analysis</h4>
                <p className="text-[11px] text-slate-400 mt-1">
                  Rule-based analysis of delivery angles ({shot.launchAngle}° launch, {shot.swingPath}° path, {shot.spinRate} RPM spin)
                  {poseAnalysis ? ' plus your pose-detected metrics.' : '.'}
                </p>
              </div>
              <button
                id="btn-trigger-coach-analysis"
                onClick={analyzeShot}
                className="flex items-center gap-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs font-mono rounded-lg transition-all shadow-md shadow-emerald-500/20 active:scale-95"
              >
                <Sparkles className="w-3.5 h-3.5" />
                ANALYZE SHOT DELIVERY
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {/* Executive Summary Card */}
              <div className="bg-slate-950/80 rounded-xl p-3.5 border border-emerald-500/30 flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest font-mono">
                    {analysis.shotShapeClassification}
                  </span>
                  <button
                    onClick={analyzeShot}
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
                    Energy Leaks &amp; Flaws
                  </div>
                  <ul className="flex flex-col gap-1 text-xs text-slate-300">
                    {analysis.leaks?.map((leak, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span>{leak}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Biomechanics Feedback */}
              <div className="bg-slate-950/60 rounded-xl p-3 border border-slate-800 flex flex-col gap-1.5">
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono">
                  Kinematic Sequence &amp; Rotation Assessment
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

              {/* 7-day practice plan derived from the drills above (L3) */}
              <div id="practice-plan" className="bg-slate-950/60 rounded-xl p-3 border border-emerald-500/30 flex flex-col gap-2">
                <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-widest font-mono">
                  <Dumbbell className="w-3.5 h-3.5 text-emerald-400" />
                  Your next 7 days — tick each day off as you practise
                </div>
                {buildPracticePlan(analysis.drills ?? [], isoDate(new Date())).map((day) => (
                  <label key={day.date} className="flex items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={doneDays.has(day.date)}
                      onChange={(e) => togglePlanDay(day.date, e.target.checked)}
                      className="accent-emerald-500"
                    />
                    <span className="font-mono text-slate-500">{day.date}</span>
                    <span className="font-bold text-white">{day.drill.name}</span>
                    <span className="text-slate-500">({day.drill.focus})</span>
                  </label>
                ))}
                <p className="text-[10px] text-slate-500">
                  Re-analyse a swing after a few days and compare it in Session History (Before/After) to see if the drill worked.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODE 2: CADDY & WIND STRATEGY */}
      {activeMode === 'caddy_advisor' && (
        <div className="flex flex-col gap-3.5">
          {/* Weather & Target Conditions Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-950/60 p-3.5 rounded-xl border border-slate-800">
            {/* Target Distance */}
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-mono text-slate-400 uppercase">Target: <span className="text-white font-bold">{fmtDist(targetYards, distanceUnit, 0)}</span></label>
              <input
                type="range"
                min={distValue(70, distanceUnit, 0)}
                max={distValue(350, distanceUnit, 0)}
                step={5}
                value={distValue(targetYards, distanceUnit, 0)}
                onChange={(e) => setTargetYards(Math.round(unitToYards(parseInt(e.target.value), distanceUnit)) )}
                className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
              />
            </div>

            {/* Wind Speed */}
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-mono text-slate-400 uppercase">Wind: <span className="text-white font-bold">{fmtSpeed(windSpeed, distanceUnit, 0)}</span></label>
              <input
                type="range"
                min={0}
                max={distanceUnit === 'm' ? 56 : 35}
                step={1}
                value={speedValue(windSpeed, distanceUnit, 0)}
                onChange={(e) => setWindSpeed(displayToMph(parseInt(e.target.value), distanceUnit))}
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
                <option value="Headwind & Left-to-Right">Headwind &amp; Left-to-Right</option>
                <option value="Direct Headwind">Direct Headwind</option>
                <option value="Tailwind & Right-to-Left">Tailwind &amp; Right-to-Left</option>
                <option value="Direct Tailwind">Direct Tailwind</option>
                <option value="Crosswind Left-to-Right">Crosswind Left-to-Right</option>
                <option value="Crosswind Right-to-Left">Crosswind Right-to-Left</option>
              </select>
            </div>

            {/* Elevation */}
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-mono text-slate-400 uppercase">Elevation: <span className="text-white font-bold">{heightValue(elevationFt, distanceUnit, 0) > 0 ? `+${heightValue(elevationFt, distanceUnit, 0)}` : `${heightValue(elevationFt, distanceUnit, 0)}`} {distanceUnit === 'm' ? 'm' : 'ft'}</span></label>
              <input
                type="range"
                min={distanceUnit === 'm' ? Math.round(-40 * FT_TO_M) : -40}
                max={distanceUnit === 'm' ? Math.round(50 * FT_TO_M) : 50}
                step={distanceUnit === 'm' ? 2 : 5}
                value={heightValue(elevationFt, distanceUnit, 0)}
                onChange={(e) => setElevationFt(distanceUnit === 'm' ? Math.round(parseInt(e.target.value) / FT_TO_M) : parseInt(e.target.value))}
                className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              id="btn-calculate-caddy"
              onClick={calculateCaddy}
              className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs font-mono rounded-lg transition-all active:scale-95"
            >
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
                    {distValue(caddyRec.playsLikeDistance, distanceUnit, 0)} <span className="text-[10px] text-slate-400 font-normal">{distanceUnit === 'm' ? 'M' : 'YDS'}</span>
                  </div>
                  <div className="text-[9px] text-slate-500 font-mono">Actual: {fmtDist(targetYards, distanceUnit, 0)}</div>
                </div>

                <div className="bg-slate-900/80 p-2.5 rounded-lg border border-slate-800">
                  <div className="text-[9px] uppercase text-slate-500 font-mono tracking-widest">Club Selection</div>
                  <div className="text-xl font-bold text-white font-mono mt-1">
                    {caddyRec.recommendedClub}
                  </div>
                  <div className="text-[9px] text-slate-400 font-mono">{caddyRec.trajectoryStyle}</div>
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
