import React, { useRef, useEffect, useCallback } from 'react';
import type { PoseFrame, DetectedSwingPhase, SwingPhaseId } from '../../types/swingAnalysis';
import {
  LEFT_SHOULDER, RIGHT_SHOULDER,
  LEFT_HIP, RIGHT_HIP,
  LEFT_WRIST, RIGHT_WRIST,
} from '../../utils/poseAnalysisUtils';

// Standard MediaPipe Pose landmark indices
const NOSE = 0;
const LEFT_EYE = 2;
const RIGHT_EYE = 5;
const LEFT_EAR = 3;
const RIGHT_EAR = 6;
const LEFT_ELBOW = 13;
const RIGHT_ELBOW = 14;
const LEFT_KNEE = 25;
const RIGHT_KNEE = 26;
const LEFT_ANKLE = 27;
const RIGHT_ANKLE = 28;

// Bone pairs: [from, to, isGolfRelevant]
const BONES: [number, number, boolean][] = [
  [LEFT_SHOULDER, RIGHT_SHOULDER, true],
  [LEFT_SHOULDER, LEFT_ELBOW, true],
  [LEFT_ELBOW, LEFT_WRIST, true],
  [RIGHT_SHOULDER, RIGHT_ELBOW, true],
  [RIGHT_ELBOW, RIGHT_WRIST, true],
  [LEFT_SHOULDER, LEFT_HIP, true],
  [RIGHT_SHOULDER, RIGHT_HIP, true],
  [LEFT_HIP, RIGHT_HIP, true],
  // Legs use the same cyan as the torso/arms (user request 2026-12-23:
  // legs previously rendered in dim slate, reading as a different overlay)
  [LEFT_HIP, LEFT_KNEE, true],
  [LEFT_KNEE, LEFT_ANKLE, true],
  [RIGHT_HIP, RIGHT_KNEE, true],
  [RIGHT_KNEE, RIGHT_ANKLE, true],
  [NOSE, LEFT_EYE, false],
  [LEFT_EYE, LEFT_EAR, false],
  [NOSE, RIGHT_EYE, false],
  [RIGHT_EYE, RIGHT_EAR, false],
];

const JOINT_INDICES = [
  NOSE, LEFT_SHOULDER, RIGHT_SHOULDER,
  LEFT_ELBOW, RIGHT_ELBOW,
  LEFT_WRIST, RIGHT_WRIST,
  LEFT_HIP, RIGHT_HIP,
  LEFT_KNEE, RIGHT_KNEE,
  LEFT_ANKLE, RIGHT_ANKLE,
];

const GOLF_JOINTS = new Set([
  LEFT_SHOULDER, RIGHT_SHOULDER, LEFT_ELBOW, RIGHT_ELBOW, LEFT_WRIST, RIGHT_WRIST,
  LEFT_HIP, RIGHT_HIP, LEFT_KNEE, RIGHT_KNEE, LEFT_ANKLE, RIGHT_ANKLE,
]);

const PHASE_COLORS: Record<SwingPhaseId, { bg: string; text: string; glow: string }> = {
  P1: { bg: '#10b981', text: '#022c22', glow: '#34d399' },
  P2: { bg: '#06b6d4', text: '#022c22', glow: '#22d3ee' },
  P4: { bg: '#f59e0b', text: '#451a03', glow: '#fbbf24' },
  P5: { bg: '#f97316', text: '#431407', glow: '#fb923c' },
  P7: { bg: '#ef4444', text: '#ffffff', glow: '#f87171' },
  P8: { bg: '#8b5cf6', text: '#ffffff', glow: '#a78bfa' },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

export function findClosestFrame(frames: PoseFrame[], timeSec: number): PoseFrame | null {
  if (!frames.length) return null;
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].timeSec < timeSec) lo = mid + 1;
    else hi = mid;
  }
  return frames[lo];
}

function findActivePhase(phases: DetectedSwingPhase[], timeSec: number): DetectedSwingPhase | null {
  if (!phases.length) return null;
  let best: DetectedSwingPhase | null = null;
  for (const p of phases) {
    if (p.timeSec <= timeSec) best = p;
  }
  return best ?? phases[0];
}

// ─── Props ────────────────────────────────────────────────────────────────────

export interface SkeletonOverlayProps {
  poseFrames: PoseFrame[];
  phases: DetectedSwingPhase[];
  videoElement: HTMLVideoElement | null;
  canvasWidth?: number;
  canvasHeight?: number;
  show?: boolean;
  className?: string;
}

export const SkeletonOverlay: React.FC<SkeletonOverlayProps> = ({
  poseFrames,
  phases,
  videoElement,
  canvasWidth = 960,
  canvasHeight = 540,
  show = true,
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);

  const renderLoop = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !show) { rafRef.current = requestAnimationFrame(renderLoop); return; }
    const ctx = canvas.getContext('2d');
    if (!ctx) { rafRef.current = requestAnimationFrame(renderLoop); return; }

    const currentTime = videoElement?.currentTime ?? 0;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const frame = findClosestFrame(poseFrames, currentTime);
    if (!frame) { rafRef.current = requestAnimationFrame(renderLoop); return; }

    const activePhase = findActivePhase(phases, currentTime);

    // Draw bones
    for (const [fromIdx, toIdx, isGolfRelevant] of BONES) {
      const from = frame.landmarks[fromIdx];
      const to = frame.landmarks[toIdx];
      if (!from || !to || from.visibility < 0.3 || to.visibility < 0.3) continue;

      ctx.save();
      ctx.beginPath();
      if (isGolfRelevant) {
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 12;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
        ctx.lineWidth = 4;
      } else {
        ctx.shadowColor = 'rgba(148, 163, 184, 0.4)';
        ctx.shadowBlur = 4;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
        ctx.lineWidth = 2;
      }
      ctx.moveTo(from.x * w, from.y * h);
      ctx.lineTo(to.x * w, to.y * h);
      ctx.stroke();
      ctx.restore();
    }

    // Draw joints
    for (const idx of JOINT_INDICES) {
      const lm = frame.landmarks[idx];
      if (!lm || lm.visibility < 0.3) continue;
      const lx = lm.x * w;
      const ly = lm.y * h;
      const isGolfJoint = GOLF_JOINTS.has(idx);
      const radius = isGolfJoint ? 6 : 4;
      ctx.save();
      ctx.beginPath();
      ctx.arc(lx, ly, radius + 2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(lx, ly, radius, 0, Math.PI * 2);
      // Dark joints (2026-12-23): bright white dots read as a second
      // "tracker" and competed with the orange ball tracer. Dark fill +
      // cyan ring keeps joints visible against sky/grass without glare.
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = isGolfJoint ? '#38bdf8' : '#64748b';
      ctx.lineWidth = 2;
      ctx.shadowColor = 'rgba(56, 189, 248, 0.6)';
      ctx.shadowBlur = 6;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Phase badge
    if (activePhase) {
      const colors = PHASE_COLORS[activePhase.id] ?? { bg: '#10b981', text: '#022c22', glow: '#34d399' };
      const badgeX = 16;
      const badgeY = 16;
      const badgeH = 28;
      const badgeW = 110;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 6);
      ctx.fillStyle = colors.bg;
      ctx.shadowColor = colors.glow;
      ctx.shadowBlur = 14;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.font = 'bold 11px monospace';
      ctx.fillStyle = colors.text;
      ctx.textBaseline = 'middle';
      ctx.fillText(`${activePhase.id} · ${activePhase.name}`, badgeX + 8, badgeY + badgeH / 2);
      const confPct = Math.round(activePhase.confidence * 100);
      const confText = `${confPct}%`;
      ctx.font = '9px monospace';
      const confW = ctx.measureText(confText).width + 10;
      const pillX = badgeX + badgeW - confW - 6;
      const pillH = 16;
      const pillY = badgeY + (badgeH - pillH) / 2;
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, confW, pillH, 4);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textBaseline = 'middle';
      ctx.fillText(confText, pillX + 5, pillY + pillH / 2);
      ctx.restore();
    }

    rafRef.current = requestAnimationFrame(renderLoop);
  }, [poseFrames, phases, videoElement, show]);

  useEffect(() => {
    rafRef.current = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [renderLoop]);

  if (!show) return null;

  return (
    <canvas
      ref={canvasRef}
      data-testid="skeleton-canvas"
      width={canvasWidth}
      height={canvasHeight}
      className={`absolute inset-0 w-full h-full object-fill z-20 pointer-events-none ${className}`}
    />
  );
};
