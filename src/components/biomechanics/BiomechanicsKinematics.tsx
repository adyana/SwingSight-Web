import React, { useState, useEffect } from 'react';
import { ShotTelemetry } from '../../types/golf';
import type { SwingAnalysisResult } from '../../types/swingAnalysis';
import { Activity, Play, Pause, CheckCircle2, ScanEye, Gauge, Timer } from 'lucide-react';
import { useDistanceUnit, speedValue, speedLabel } from '../../utils/units';

interface BiomechanicsKinematicsProps {
  shot: ShotTelemetry;
  analysis?: SwingAnalysisResult | null;
}

type SwingPhase = 'P1' | 'P2' | 'P4' | 'P5' | 'P7' | 'P8';

interface PhaseDetail {
  id: SwingPhase;
  code: string;
  name: string;
  description: string;
  spineAngle: number;
  shoulderTurn: number;
  hipTurn: number;
  wristHinge: number;
  leadWeightPct: number;
  shaftLean: number;
}

/** Quality rates are stored as percents (100, 79.9) by the hook but legacy
 *  sessions/tests used fractions (1, 0.799) — normalize ≤1 by ×100 so neither
 *  renders as 10000% / 7990% (2026-12-20 bug). */
const pct = (v: number): string => (v <= 1 ? v * 100 : v).toFixed(0);

export const BiomechanicsKinematics: React.FC<BiomechanicsKinematicsProps> = ({ shot, analysis }) => {
  const distanceUnit = useDistanceUnit();
  const [activePhase, setActivePhase] = useState<SwingPhase>('P7');
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);

  // Look up the detected phase from pose analysis (if any)
  const detectedPhase = (id: SwingPhase) =>
    analysis?.phases.find((p) => p.id === id) ?? null;

  // Quality color helper
  const qualityTone = (score: number) =>
    score >= 75 ? 'text-emerald-400' : score >= 50 ? 'text-amber-400' : 'text-red-400';

  const phases: PhaseDetail[] = [
    {
      id: 'P1',
      code: 'P1',
      name: 'Address & Setup',
      description: 'Athletic posture with balanced weight (50/50), neutral spine tilt, and relaxed arm hang.',
      spineAngle: shot.biomechanics.addressSpine,
      shoulderTurn: 0,
      hipTurn: 0,
      wristHinge: 15,
      leadWeightPct: 50,
      shaftLean: 2.0,
    },
    {
      id: 'P2',
      code: 'P2',
      name: 'Takeaway',
      description: 'Low-and-slow one-piece takeaway — club, hands, arms and shoulders moving together as a unit.',
      spineAngle: shot.biomechanics.addressSpine + 1,
      shoulderTurn: 15,
      hipTurn: 5,
      wristHinge: 25,
      leadWeightPct: 45,
      shaftLean: 1.5,
    },
    {
      id: 'P4',
      code: 'P4',
      name: 'Top of Backswing',
      description: 'Full 90°+ shoulder coil against 45° loaded pelvis with 90° wrist cock and trail side loading.',
      spineAngle: shot.biomechanics.addressSpine + 4,
      shoulderTurn: shot.biomechanics.shoulderTurn,
      hipTurn: shot.biomechanics.hipTurnTop,
      wristHinge: shot.biomechanics.wristHingeTop,
      leadWeightPct: 20, // 80% Trail foot
      shaftLean: 0,
    },
    {
      id: 'P5',
      code: 'P5',
      name: 'Transition',
      description: 'Lower body fires first — weight shifts to lead foot while hands drop into the "slot" with lag maintained.',
      spineAngle: shot.biomechanics.addressSpine + 6,
      shoulderTurn: 85,
      hipTurn: 30,
      wristHinge: 85,
      leadWeightPct: 40,
      shaftLean: 3.0,
    },
    {
      id: 'P7',
      code: 'P7',
      name: 'Impact Delivery',
      description: 'Dynamic forward shaft lean, cleared pelvis (38°+ open), side bend, and 80%+ pressure in lead heel.',
      spineAngle: shot.biomechanics.addressSpine + 8,
      shoulderTurn: 22,
      hipTurn: shot.biomechanics.impactHipTurn,
      wristHinge: 20,
      leadWeightPct: shot.biomechanics.weightTransferLead,
      shaftLean: shot.biomechanics.shaftLean,
    },
    {
      id: 'P8',
      code: 'P8',
      name: 'Full Balanced Finish',
      description: '100% weight rotated onto lead foot, chest pointing left of target, belt buckle facing target.',
      spineAngle: 12,
      shoulderTurn: 105,
      hipTurn: 90,
      wristHinge: 90,
      leadWeightPct: 95,
      shaftLean: -10,
    },
  ];

  const currentPhaseDetail = phases.find((p) => p.id === activePhase) || phases[4]; // default to P7

  // Auto-play loop through 6 swing phases
  useEffect(() => {
    if (!isAutoPlaying) return;
    const order: SwingPhase[] = ['P1', 'P2', 'P4', 'P5', 'P7', 'P8'];
    const interval = setInterval(() => {
      setActivePhase((prev) => {
        const nextIdx = (order.indexOf(prev) + 1) % order.length;
        return order[nextIdx];
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [isAutoPlaying]);

  // Render 2D SVG Kinematic Skeletal Mannequin for current phase
  const renderSkeleton = () => {
    // Dynamic joint coordinates based on phase
    let head = { x: 180, y: 70 };
    let neck = { x: 180, y: 100 };
    let pelvis = { x: 180, y: 220 };
    let leftShoulder = { x: 145, y: 110 };
    let rightShoulder = { x: 215, y: 110 };
    let leftElbow = { x: 130, y: 165 };
    let rightElbow = { x: 230, y: 165 };
    let hands = { x: 180, y: 215 };
    let leftHip = { x: 160, y: 225 };
    let rightHip = { x: 200, y: 225 };
    let leftKnee = { x: 155, y: 310 };
    let rightKnee = { x: 205, y: 310 };
    let leftAnkle = { x: 145, y: 390 };
    let rightAnkle = { x: 215, y: 390 };
    let clubHead = { x: 180, y: 400 };

    if (activePhase === 'P1') {
      // Address
      head = { x: 180, y: 75 };
      neck = { x: 180, y: 105 };
      pelvis = { x: 180, y: 220 };
      leftShoulder = { x: 150, y: 115 };
      rightShoulder = { x: 210, y: 115 };
      leftElbow = { x: 160, y: 170 };
      rightElbow = { x: 200, y: 170 };
      hands = { x: 180, y: 225 };
      clubHead = { x: 180, y: 400 };
    } else if (activePhase === 'P2') {
      // Takeaway — club low and away, arms extended
      head = { x: 180, y: 75 };
      neck = { x: 180, y: 105 };
      pelvis = { x: 180, y: 220 };
      leftShoulder = { x: 155, y: 115 };
      rightShoulder = { x: 205, y: 115 };
      leftElbow = { x: 140, y: 155 };
      rightElbow = { x: 210, y: 145 };
      hands = { x: 240, y: 180 };
      clubHead = { x: 280, y: 220 };
      leftKnee = { x: 158, y: 310 };
      rightKnee = { x: 202, y: 308 };
    } else if (activePhase === 'P4') {
      // Top of Backswing
      head = { x: 185, y: 72 };
      neck = { x: 185, y: 102 };
      pelvis = { x: 182, y: 220 };
      leftShoulder = { x: 195, y: 115 };
      rightShoulder = { x: 155, y: 105 };
      leftElbow = { x: 210, y: 75 };
      rightElbow = { x: 190, y: 85 };
      hands = { x: 225, y: 65 };
      clubHead = { x: 110, y: 75 };
      rightKnee = { x: 200, y: 305 };
      leftKnee = { x: 170, y: 315 };
    } else if (activePhase === 'P5') {
      // Transition — lower body fires first, hips start clearing
      head = { x: 183, y: 74 };
      neck = { x: 183, y: 104 };
      pelvis = { x: 178, y: 218 };
      leftShoulder = { x: 188, y: 112 };
      rightShoulder = { x: 160, y: 108 };
      leftElbow = { x: 200, y: 85 };
      rightElbow = { x: 180, y: 95 };
      hands = { x: 215, y: 80 };
      clubHead = { x: 120, y: 85 };
      leftKnee = { x: 152, y: 308 };
      rightKnee = { x: 198, y: 306 };
    } else if (activePhase === 'P7') {
      // Impact
      head = { x: 176, y: 78 };
      neck = { x: 176, y: 108 };
      pelvis = { x: 168, y: 218 };
      leftShoulder = { x: 140, y: 105 };
      rightShoulder = { x: 205, y: 120 };
      leftElbow = { x: 145, y: 165 };
      rightElbow = { x: 185, y: 175 };
      hands = { x: 170, y: 230 };
      clubHead = { x: 180, y: 400 };
      leftKnee = { x: 145, y: 305 };
      rightKnee = { x: 185, y: 310 };
      rightAnkle = { x: 210, y: 385 };
    } else if (activePhase === 'P8') {
      // Finish
      head = { x: 170, y: 70 };
      neck = { x: 170, y: 98 };
      pelvis = { x: 165, y: 215 };
      leftShoulder = { x: 180, y: 105 };
      rightShoulder = { x: 150, y: 100 };
      leftElbow = { x: 140, y: 65 };
      rightElbow = { x: 160, y: 70 };
      hands = { x: 135, y: 60 };
      clubHead = { x: 230, y: 120 };
      leftKnee = { x: 160, y: 305 };
      rightKnee = { x: 170, y: 315 };
      rightAnkle = { x: 215, y: 375 }; // up on toe
    }

    return (
      <svg viewBox="0 0 360 430" className="w-full h-auto max-h-[360px] select-none block">
        <defs>
          <filter id="jointGlow">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Ground Line */}
        <line x1="40" y1="400" x2="320" y2="400" stroke="#334155" strokeWidth="2" strokeDasharray="4 4" />
        <text x="50" y="415" className="text-[10px] fill-slate-500 font-mono">
          Ground Reaction Line
        </text>

        {/* Head Stability Circle */}
        <circle
          cx={head.x}
          cy={head.y}
          r="22"
          fill="none"
          stroke="#facc15"
          strokeWidth="1.5"
          strokeDasharray="3 3"
        />

        {/* Bones / Segments */}
        {/* Spine */}
        <line x1={neck.x} y1={neck.y} x2={pelvis.x} y2={pelvis.y} stroke="#38bdf8" strokeWidth="4" strokeLinecap="round" />
        
        {/* Shoulders */}
        <line x1={leftShoulder.x} y1={leftShoulder.y} x2={rightShoulder.x} y2={rightShoulder.y} stroke="#38bdf8" strokeWidth="4" />
        {/* Arms */}
        <line x1={leftShoulder.x} y1={leftShoulder.y} x2={leftElbow.x} y2={leftElbow.y} stroke="#34d399" strokeWidth="3" />
        <line x1={leftElbow.x} y1={leftElbow.y} x2={hands.x} y2={hands.y} stroke="#34d399" strokeWidth="3" />
        <line x1={rightShoulder.x} y1={rightShoulder.y} x2={rightElbow.x} y2={rightElbow.y} stroke="#34d399" strokeWidth="3" />
        <line x1={rightElbow.x} y1={rightElbow.y} x2={hands.x} y2={hands.y} stroke="#34d399" strokeWidth="3" />

        {/* Golf Club Shaft */}
        <line x1={hands.x} y1={hands.y} x2={clubHead.x} y2={clubHead.y} stroke="#f59e0b" strokeWidth="3.5" strokeLinecap="round" />
        {/* Club Head */}
        <rect x={clubHead.x - 6} y={clubHead.y - 4} width="16" height="8" rx="2" fill="#f59e0b" />

        {/* Pelvis / Hips */}
        <line x1={leftHip.x} y1={leftHip.y} x2={rightHip.x} y2={rightHip.y} stroke="#a78bfa" strokeWidth="4" />
        {/* Legs */}
        <line x1={leftHip.x} y1={leftHip.y} x2={leftKnee.x} y2={leftKnee.y} stroke="#a78bfa" strokeWidth="3" />
        <line x1={leftKnee.x} y1={leftKnee.y} x2={leftAnkle.x} y2={leftAnkle.y} stroke="#a78bfa" strokeWidth="3" />
        <line x1={rightHip.x} y1={rightHip.y} x2={rightKnee.x} y2={rightKnee.y} stroke="#a78bfa" strokeWidth="3" />
        <line x1={rightKnee.x} y1={rightKnee.y} x2={rightAnkle.x} y2={rightAnkle.y} stroke="#a78bfa" strokeWidth="3" />

        {/* Joint Nodes */}
        {[
          head, neck, leftShoulder, rightShoulder, leftElbow, rightElbow,
          hands, pelvis, leftHip, rightHip, leftKnee, rightKnee, leftAnkle, rightAnkle
        ].map((pt, i) => (
          <circle
            key={i}
            cx={pt.x}
            cy={pt.y}
            r="4.5"
            fill="#ffffff"
            stroke="#0284c7"
            strokeWidth="2"
            filter="url(#jointGlow)"
          />
        ))}

        {/* Kinematic Angle Overlay Labels */}
        <g>
          {/* Spine Tilt Badge */}
          <rect x="235" y="140" width="105" height="24" rx="6" fill="#0f172a" stroke="#38bdf8" strokeWidth="1" />
          <text x="242" y="156" className="text-[10px] fill-sky-400 font-mono font-bold">
            Spine: {currentPhaseDetail.spineAngle}°
          </text>

          {/* Shoulder Turn Badge */}
          <rect x="235" y="170" width="105" height="24" rx="6" fill="#0f172a" stroke="#34d399" strokeWidth="1" />
          <text x="242" y="186" className="text-[10px] fill-emerald-400 font-mono font-bold">
            Shoulder: {currentPhaseDetail.shoulderTurn}°
          </text>

          {/* Hip Turn Badge */}
          <rect x="235" y="200" width="105" height="24" rx="6" fill="#0f172a" stroke="#a78bfa" strokeWidth="1" />
          <text x="242" y="216" className="text-[10px] fill-purple-400 font-mono font-bold">
            Pelvis: {currentPhaseDetail.hipTurn}°
          </text>

          {/* Shaft Lean Badge */}
          <rect x="235" y="230" width="105" height="24" rx="6" fill="#0f172a" stroke="#f59e0b" strokeWidth="1" />
          <text x="242" y="246" className="text-[10px] fill-amber-400 font-mono font-bold">
            Shaft Lean: {currentPhaseDetail.shaftLean}°
          </text>
        </g>
      </svg>
    );
  };

  return (
    <div id="biomechanics-kinematics-section" className="w-full flex flex-col gap-4">
      {/* Pose Analysis Panel (from browser-local video analysis) */}
      {analysis && (
        <div className="bg-slate-900/40 backdrop-blur-md rounded-xl p-4 border border-emerald-500/30 shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                <ScanEye className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-white uppercase tracking-widest font-mono">
                  Browser-Local Pose Analysis
                </h3>
                <p className="text-[11px] text-slate-400">
                  Detected {analysis.phases.length} phases · {analysis.perspective} view · {analysis.durationSec.toFixed(1)}s clip
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className={`text-lg font-bold font-mono ${qualityTone(analysis.quality.score)}`}>
                {analysis.quality.score}
                <span className="text-[10px] text-slate-500">/100</span>
              </span>
              <span className="text-[10px] font-mono text-slate-400 uppercase bg-slate-950/60 px-2 py-1 rounded border border-slate-800">
                Quality
              </span>
            </div>
          </div>

          {/* Quality + Metrics grid */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2 mt-3">
            <div className="rounded bg-slate-950/60 border border-slate-800 p-2">
              <div className="flex items-center gap-1 text-[9px] text-slate-500 uppercase font-mono mb-1"><Gauge className="w-3 h-3" /> Pose Detection</div>
              <div className="text-sm font-bold text-emerald-400 font-mono">{pct(analysis.quality.poseDetectionRate)}%</div>
            </div>
            <div className="rounded bg-slate-950/60 border border-slate-800 p-2">
              <div className="text-[9px] text-slate-500 uppercase font-mono mb-1">Avg Confidence</div>
              <div className="text-sm font-bold text-slate-200 font-mono">{pct(analysis.quality.averageLandmarkConfidence)}%</div>
            </div>
            <div className="rounded bg-slate-950/60 border border-slate-800 p-2">
              <div className="flex items-center gap-1 text-[9px] text-slate-500 uppercase font-mono mb-1"><Timer className="w-3 h-3" /> Tempo</div>
              <div className="text-sm font-bold text-slate-200 font-mono">
                {analysis.metrics.tempoRatio != null ? `${analysis.metrics.tempoRatio.toFixed(1)}:1` : '—'}
              </div>
            </div>
            <div className="rounded bg-slate-950/60 border border-slate-800 p-2">
              <div className="text-[9px] text-slate-500 uppercase font-mono mb-1">Spine Angle*</div>
              <div className="text-sm font-bold text-slate-200 font-mono">{analysis.metrics.spineAngleEstimate != null ? `${analysis.metrics.spineAngleEstimate.toFixed(1)}°` : '—'}</div>
            </div>
            <div className="rounded bg-slate-950/60 border border-slate-800 p-2">
              <div className="text-[9px] text-slate-500 uppercase font-mono mb-1">Shoulder Tilt*</div>
              <div className="text-sm font-bold text-slate-200 font-mono">{analysis.metrics.shoulderTiltEstimate != null ? `${analysis.metrics.shoulderTiltEstimate.toFixed(1)}°` : '—'}</div>
            </div>
            <div className="rounded bg-slate-950/60 border border-slate-800 p-2">
              <div className="text-[9px] text-slate-500 uppercase font-mono mb-1">Center Shift*</div>
              <div className="text-sm font-bold text-slate-200 font-mono">{analysis.metrics.centerShiftProxy != null ? analysis.metrics.centerShiftProxy.toFixed(3) : '—'}</div>
            </div>
          </div>

          {analysis.quality.messages.length > 0 && (
            <div className="mt-3 rounded bg-slate-950/40 border border-slate-800 p-2.5">
              <p className="text-[10px] text-slate-500 uppercase font-mono mb-1">Analysis Notes</p>
              {analysis.quality.messages.map((m) => (
                <p key={m} className="text-[11px] text-slate-400">• {m}</p>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4 PGA Swing Mechanics Gauges Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* 1. Club Head Speed Gauge (Circular Dial from Design) */}
        <div className="bg-slate-900/40 rounded-xl p-4 border border-slate-800 shadow-sm flex flex-col items-center justify-between">
          <div className="w-full flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest font-mono">Club Speed</span>
            <span className="text-[9px] font-mono text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/30">
              PGA {speedValue(114, distanceUnit, 0)}
            </span>
          </div>
          <div className="relative my-2 w-28 h-28 flex items-center justify-center">
            <svg className="w-24 h-24 transform -rotate-90">
              <circle cx="48" cy="48" r="38" stroke="currentColor" strokeWidth="4" fill="transparent" className="text-slate-800" />
              <circle
                cx="48"
                cy="48"
                r="38"
                stroke="currentColor"
                strokeWidth="4"
                fill="transparent"
                strokeDasharray="238.7"
                strokeDashoffset={238.7 - (Math.min(130, shot.clubheadSpeed) / 130) * 238.7}
                className="text-emerald-500 transition-all duration-700"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-2xl font-bold font-mono text-white tracking-tight">{speedValue(shot.clubheadSpeed, distanceUnit, 0)}</span>
              <span className="text-[8px] text-slate-500 font-mono">{speedLabel(distanceUnit).toUpperCase()}</span>
            </div>
          </div>
          <div className="w-full text-[9px] text-slate-500 font-mono flex justify-between">
            <span>Amateur: {speedValue(85, distanceUnit, 0)}-{speedValue(95, distanceUnit, 0)}</span>
            <span>Tour: {speedValue(114, distanceUnit, 0)}+</span>
          </div>
        </div>

        {/* 2. Swing Path Gauge (In-to-Out vs Out-to-In) */}
        <div className="bg-slate-900/40 rounded-xl p-4 border border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest font-mono">Swing Path</span>
            <span className="text-[9px] font-mono text-cyan-400 bg-cyan-500/10 px-1.5 py-0.5 rounded border border-cyan-500/30">
              Opt: +2°..+4°
            </span>
          </div>
          <div className="my-3 flex flex-col items-center">
            <div
              className={`text-3xl font-bold font-mono ${
                shot.swingPath > 0 ? 'text-emerald-400' : shot.swingPath < 0 ? 'text-amber-400' : 'text-slate-200'
              }`}
            >
              {shot.swingPath > 0 ? `+${shot.swingPath}°` : `${shot.swingPath}°`}
            </div>
            <div className="text-[11px] font-medium text-slate-300 font-mono mt-1">
              {shot.swingPath > 0 ? 'In-to-Out (Draw)' : shot.swingPath < 0 ? 'Out-to-In (Fade)' : 'Square Path'}
            </div>
          </div>
          <div className="text-[9px] text-slate-500 font-mono flex justify-between">
            <span>-6° Slice</span>
            <span>0°</span>
            <span>+6° Hook</span>
          </div>
        </div>

        {/* 3. Tempo Ratio Gauge (3:1 Benchmark) */}
        <div className="bg-slate-900/40 rounded-xl p-4 border border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest font-mono">Tempo Ratio</span>
            <span className="text-[9px] font-mono text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/30">
              PGA 3.0:1
            </span>
          </div>
          <div className="my-3 flex flex-col items-center">
            <div className="text-3xl font-bold text-white font-mono">
              {shot.biomechanics.tempoRatio.toFixed(1)}:1
            </div>
            <div className="text-[11px] text-slate-400 font-mono mt-1">
              {shot.biomechanics.backswingTimeSec}s / {shot.biomechanics.downswingTimeSec}s
            </div>
          </div>
          <div className="text-[9px] text-slate-500 font-mono flex justify-between">
            <span>Fast (2.4:1)</span>
            <span className="text-emerald-400">PGA Tour Gold</span>
            <span>Slow (3.8:1)</span>
          </div>
        </div>

        {/* 4. Attack Angle Gauge */}
        <div className="bg-slate-900/40 rounded-xl p-4 border border-slate-800 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest font-mono">Attack Angle</span>
            <span className="text-[9px] font-mono text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/30">
              {shot.club.category === 'wood' ? '+2° to +4°' : '-3° to -5°'}
            </span>
          </div>
          <div className="my-3 flex flex-col items-center">
            <div
              className={`text-3xl font-bold font-mono ${
                shot.attackAngle > 0 ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {shot.attackAngle > 0 ? `+${shot.attackAngle}°` : `${shot.attackAngle}°`}
            </div>
            <div className="text-[11px] font-medium text-slate-300 font-mono mt-1">
              {shot.attackAngle > 0 ? 'Ascending Blow (High Launch)' : 'Descending Turf Strike'}
            </div>
          </div>
          <div className="text-[9px] text-slate-500 font-mono flex justify-between">
            <span>-6° Steep</span>
            <span>0° Level</span>
            <span>+6° Sweep</span>
          </div>
        </div>
      </div>

      {/* Kinematic Skeleton Overlay & Sequence Stepper */}
      <div className="bg-slate-900/40 backdrop-blur-md rounded-xl p-4 border border-slate-800 shadow-md grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: 4-Phase Stepper Navigation */}
        <div className="lg:col-span-4 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Activity className="w-3.5 h-3.5 text-emerald-400" />
                <h3 className="text-xs font-bold text-slate-200 uppercase tracking-widest font-mono">
                  Kinematic Sequence
                </h3>
              </div>
              <button
                id="btn-auto-play-kinematics"
                onClick={() => setIsAutoPlaying(!isAutoPlaying)}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono font-semibold rounded-lg border transition-all ${
                  isAutoPlaying
                    ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-400'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300'
                }`}
              >
                {isAutoPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                {isAutoPlaying ? 'PAUSE' : 'SEQUENCE'}
              </button>
            </div>

            {/* 4 Phase Buttons */}
            <div className="flex flex-col gap-1.5">
              {phases.map((p) => {
                const isSelected = activePhase === p.id;
                return (
                  <button
                    key={p.id}
                    id={`phase-btn-${p.id}`}
                    onClick={() => {
                      setIsAutoPlaying(false);
                      setActivePhase(p.id);
                    }}
                    className={`p-2.5 rounded-lg border text-left transition-all ${
                      isSelected
                        ? 'bg-emerald-500/10 border-emerald-500/50 text-white shadow-sm'
                        : 'bg-slate-950/40 hover:bg-slate-900/60 border-slate-800 text-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-5 h-5 rounded flex items-center justify-center text-[10px] font-bold font-mono ${
                            isSelected ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {p.code}
                        </span>
                        <span className="font-semibold text-xs text-slate-200">{p.name}</span>
                      </div>
                      {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                    </div>
                    {detectedPhase(p.id) && (
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className={`text-[10px] font-mono font-bold ${qualityTone(Math.round(detectedPhase(p.id)!.confidence * 100))}`}>
                          {detectedPhase(p.id)!.timeSec.toFixed(2)}s
                        </span>
                        <span className="text-[9px] font-mono text-slate-500">
                          · {Math.round(detectedPhase(p.id)!.confidence * 100)}% conf
                        </span>
                      </div>
                    )}
                    <p className="text-[11px] text-slate-400 mt-1 line-clamp-1">{p.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Weight Distribution Visual Bar */}
          <div className="bg-slate-950/60 rounded-lg p-2.5 border border-slate-800">
            <div className="flex justify-between text-xs font-mono mb-1">
              <span className="text-slate-400 text-[10px] uppercase font-mono">Weight Distribution:</span>
              <span className="text-emerald-400 font-bold text-xs">
                {currentPhaseDetail.leadWeightPct}% Lead / {100 - currentPhaseDetail.leadWeightPct}% Trail
              </span>
            </div>
            <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden flex">
              <div
                className="bg-emerald-500 h-full transition-all duration-300"
                style={{ width: `${currentPhaseDetail.leadWeightPct}%` }}
              />
              <div
                className="bg-slate-700 h-full transition-all duration-300"
                style={{ width: `${100 - currentPhaseDetail.leadWeightPct}%` }}
              />
            </div>
            <div className="flex justify-between text-[9px] text-slate-500 font-mono mt-1">
              <span>Lead (Left)</span>
              <span>Trail (Right)</span>
            </div>
          </div>
        </div>

        {/* Center/Right: SVG Kinematic Skeletal Mannequin View */}
        <div className="lg:col-span-8 bg-slate-950/80 rounded-lg p-3 border border-slate-800 flex flex-col items-center justify-center relative">
          <div className="absolute top-2.5 left-2.5 bg-slate-900/90 px-2.5 py-0.5 rounded border border-slate-800 text-[11px] font-mono text-slate-300">
            Phase: <span className="font-bold text-emerald-400">{currentPhaseDetail.name}</span>
          </div>

          {renderSkeleton()}
        </div>
      </div>

      {/* Provenance note: the mannequin phases are a reference model. Only
          values in the pose panel above (when a video was analyzed) are
          measured from the golfer; per-phase angles/weight below are
          illustrative model defaults derived from the shot's telemetry. */}
      <p className="text-[10px] leading-relaxed text-slate-500">
        Provenance: the phase mannequin above is a <span className="text-slate-300">reference model</span> driven by
        the current shot telemetry
        {analysis
          ? ' — pose-panel values marked * are measured from your video; per-phase angles remain model estimates.'
          : ' — analyze a swing video above to replace model values with pose-measured estimates.'}
      </p>
    </div>
  );
};
