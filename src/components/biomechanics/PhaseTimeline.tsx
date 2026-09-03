import React, { useCallback, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { DetectedSwingPhase, PoseFrame, SwingPhaseId } from '../../types/swingAnalysis';
import { closestPoseFrame } from '../../utils/poseAnalysisUtils';

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */

const PHASE_COLORS: Record<
  SwingPhaseId,
  { bg: string; ring: string; text: string; badge: string }
> = {
  P1: {
    bg: 'bg-sky-500',
    ring: 'ring-sky-400',
    text: 'text-sky-400',
    badge: 'bg-sky-500 text-slate-950',
  },
  P2: {
    bg: 'bg-cyan-500',
    ring: 'ring-cyan-400',
    text: 'text-cyan-400',
    badge: 'bg-cyan-500 text-slate-950',
  },
  P4: {
    bg: 'bg-amber-500',
    ring: 'ring-amber-400',
    text: 'text-amber-400',
    badge: 'bg-amber-500 text-slate-950',
  },
  P5: {
    bg: 'bg-orange-500',
    ring: 'ring-orange-400',
    text: 'text-orange-400',
    badge: 'bg-orange-500 text-slate-950',
  },
  P7: {
    bg: 'bg-red-500',
    ring: 'ring-red-400',
    text: 'text-red-400',
    badge: 'bg-red-500 text-white',
  },
  P8: {
    bg: 'bg-emerald-500',
    ring: 'ring-emerald-400',
    text: 'text-emerald-400',
    badge: 'bg-emerald-500 text-slate-950',
  },
};

const PHASE_LABELS: Record<SwingPhaseId, string> = {
  P1: 'Address',
  P2: 'Takeaway',
  P4: 'Top',
  P5: 'Transition',
  P7: 'Impact',
  P8: 'Finish',
};

/* ------------------------------------------------------------------ */
/*  Props                                                              */
/* ------------------------------------------------------------------ */

export interface PhaseTimelineProps {
  /** Total video duration in seconds. */
  durationSec: number;
  /** Current detected/corrected phases. */
  phases: DetectedSwingPhase[];
  /** The original auto-detected phases (for reset). */
  originalPhases: DetectedSwingPhase[];
  /** Pose frames used for the frame preview. */
  poseFrames: PoseFrame[];
  /** Called when the user drags a phase marker to a new time. */
  onPhaseUpdate: (updatedPhase: DetectedSwingPhase) => void;
  /** Called when the user clicks "Reset to Auto". */
  onResetToAuto: () => void;
  /** Current scrub/preview time in seconds (controlled externally). */
  currentTimeSec?: number;
  /** Called when the user clicks on the timeline to scrub. */
  onScrub?: (timeSec: number) => void;
  /** Callback to seek the video to a specific time for preview. */
  onSeekPreview?: (timeSec: number) => void;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export const PhaseTimeline: React.FC<PhaseTimelineProps> = ({
  durationSec,
  phases,
  originalPhases: _originalPhases,
  poseFrames,
  onPhaseUpdate,
  onResetToAuto,
  currentTimeSec,
  onScrub,
  onSeekPreview,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<SwingPhaseId | null>(null);
  const [hoverTime, setHoverTime] = useState<number | null>(null);

  /* ---- Helpers ---- */

  const timeToPercent = (timeSec: number) =>
    durationSec > 0 ? (timeSec / durationSec) * 100 : 0;

  const clientXToTime = useCallback(
    (clientX: number): number => {
      const track = trackRef.current;
      if (!track || durationSec <= 0) return 0;
      const rect = track.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return ratio * durationSec;
    },
    [durationSec],
  );

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m > 0 ? `${m}:${s.toFixed(1).padStart(4, '0')}` : `${s.toFixed(2)}s`;
  };

  /* ---- Drag handlers ---- */

  const handlePointerDown = useCallback(
    (phaseId: SwingPhaseId, e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
      setDragging(phaseId);
    },
    [],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      const track = trackRef.current;
      if (!track) return;
      const newTime = clientXToTime(e.clientX);

      // If dragging a phase marker
      if (dragging) {
        const sorted = [...phases].sort((a, b) => a.timeSec - b.timeSec);
        const idx = sorted.findIndex((p) => p.id === dragging);
        if (idx === -1) return;
        const prevBound = idx > 0 ? sorted[idx - 1].timeSec + 0.01 : 0;
        const nextBound =
          idx < sorted.length - 1 ? sorted[idx + 1].timeSec - 0.01 : durationSec;
        const clamped = Math.max(prevBound, Math.min(nextBound, newTime));

        onPhaseUpdate({
          ...sorted[idx],
          timeSec: Number(clamped.toFixed(3)),
          manuallyAdjusted: true,
        });
        onSeekPreview?.(clamped);
        return;
      }

      // Hover preview
      setHoverTime(newTime);
      onSeekPreview?.(newTime);
    },
    [dragging, phases, durationSec, clientXToTime, onPhaseUpdate, onSeekPreview],
  );

  const handlePointerUp = useCallback(() => {
    setDragging(null);
    setHoverTime(null);
  }, []);

  const handleTrackClick = useCallback(
    (e: React.MouseEvent) => {
      if (dragging) return;
      if ((e.target as HTMLElement).dataset.phase) return;
      const time = clientXToTime(e.clientX);
      onScrub?.(time);
      onSeekPreview?.(time);
    },
    [dragging, clientXToTime, onScrub, onSeekPreview],
  );

  /* ---- Derived state ---- */

  const previewFrame =
    hoverTime !== null ? closestPoseFrame(poseFrames, hoverTime) : null;

  const hasManualEdits = phases.some((p) => p.manuallyAdjusted);
  const sorted = [...phases].sort((a, b) => a.timeSec - b.timeSec);

  return (
    <div className="w-full bg-slate-950/60 rounded-xl p-3.5 border border-slate-800 flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider font-mono">
            Phase Timeline
          </h4>
          {hasManualEdits && (
            <span className="px-1.5 py-0.5 text-[9px] font-mono font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded">
              MANUALLY ADJUSTED
            </span>
          )}
        </div>
        <button
          id="btn-reset-phase-auto"
          onClick={onResetToAuto}
          disabled={!hasManualEdits}
          className="flex items-center gap-1 px-2 py-1 text-[10px] font-mono font-bold text-slate-400 hover:text-white bg-slate-900/80 hover:bg-slate-800 border border-slate-800 rounded-lg transition-all disabled:opacity-30 disabled:cursor-not-allowed"
        >
          <RotateCcw className="w-3 h-3" />
          RESET TO AUTO
        </button>
      </div>

      {/* Timeline Track */}
      <div
        ref={trackRef}
        className="relative w-full h-16 bg-slate-900 rounded-lg border border-slate-800 cursor-crosshair select-none touch-none"
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onClick={handleTrackClick}
      >
        {/* Time axis */}
        <div className="absolute inset-x-0 top-0 h-4 flex items-end pointer-events-none">
          <div className="w-full flex justify-between px-1">
            {[0, 0.25, 0.5, 0.75, 1].map((frac) => (
              <span key={frac} className="text-[8px] font-mono text-slate-600 leading-none">
                {formatTime(frac * durationSec)}
              </span>
            ))}
          </div>
        </div>

        {/* Grid lines */}
        <div className="absolute inset-x-0 top-4 bottom-0 pointer-events-none overflow-hidden">
          {[0.25, 0.5, 0.75].map((frac) => (
            <div
              key={frac}
              className="absolute top-0 bottom-0 w-px bg-slate-800/60"
              style={{ left: `${frac * 100}%` }}
            />
          ))}
        </div>

        {/* Current time playhead */}
        {currentTimeSec !== undefined && currentTimeSec !== null && (
          <div
            className="absolute top-4 bottom-0 w-0.5 bg-white/40 pointer-events-none z-10"
            style={{ left: `${timeToPercent(currentTimeSec)}%` }}
          >
            <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-white rounded-full" />
          </div>
        )}

        {/* Hover time indicator */}
        {hoverTime !== null && dragging === null && (
          <div
            className="absolute top-4 bottom-0 w-px bg-slate-500/40 pointer-events-none z-10"
            style={{ left: `${timeToPercent(hoverTime)}%` }}
          />
        )}

        {/* Phase markers */}
        {sorted.map((phase) => {
          const colors = PHASE_COLORS[phase.id];
          const leftPct = timeToPercent(phase.timeSec);
          const isDragging = dragging === phase.id;
          const isManual = phase.manuallyAdjusted;

          return (
            <div
              key={phase.id}
              data-phase={phase.id}
              className="absolute top-3 bottom-0 flex flex-col items-center z-20"
              style={{ left: `${leftPct}%`, transform: 'translateX(-50%)' }}
            >
              {/* Phase line */}
              <div
                className={`w-0.5 flex-1 ${colors.bg} transition-opacity ${
                  isDragging ? 'opacity-100' : 'opacity-70'
                }`}
              />

              {/* Drag handle */}
              <div
                onPointerDown={(e) => handlePointerDown(phase.id, e)}
                className={`relative flex flex-col items-center cursor-grab active:cursor-grabbing touch-none ${
                  isDragging ? 'scale-110' : 'hover:scale-105'
                } transition-transform`}
              >
                {/* Marker diamond */}
                <div
                  className={`w-4 h-4 ${colors.bg} rotate-45 rounded-sm border-2 border-slate-950 shadow-lg ring-2 ${
                    colors.ring
                  } ${isDragging ? 'ring-offset-1 ring-offset-slate-900' : ''}`}
                />

                {/* Label pill */}
                <div
                  className={`absolute -top-5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold whitespace-nowrap ${
                    isManual
                      ? `${colors.badge} ring-1 ring-amber-400`
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {phase.id}
                </div>

                {/* Time tooltip */}
                <div className="absolute -bottom-5 left-1/2 -translate-x-1/2 text-[9px] font-mono text-slate-400 whitespace-nowrap">
                  {formatTime(phase.timeSec)}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Phase Legend Row */}
      <div className="flex items-center gap-3 flex-wrap">
        {sorted.map((phase) => {
          const colors = PHASE_COLORS[phase.id];
          return (
            <div key={phase.id} className="flex items-center gap-1.5">
              <div className={`w-2.5 h-2.5 rounded-sm ${colors.bg}`} />
              <span className={`text-[10px] font-mono font-bold ${colors.text}`}>
                {phase.id}
              </span>
              <span className="text-[10px] font-mono text-slate-500">
                {PHASE_LABELS[phase.id]}
              </span>
              <span className="text-[9px] font-mono text-slate-600">
                {formatTime(phase.timeSec)}
              </span>
              {phase.manuallyAdjusted && (
                <span className="text-[8px] font-mono text-amber-500 font-bold">
                  manually adjusted
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Hover frame preview */}
      {previewFrame && hoverTime !== null && dragging === null && (
        <div className="flex items-center gap-2 text-[10px] font-mono text-slate-500 border-t border-slate-800 pt-2">
          <span className="text-slate-400 font-bold">Preview:</span>
          <span>{formatTime(hoverTime)}</span>
          <span className="text-slate-600">&middot;</span>
          <span>Frame confidence: {Math.round(previewFrame.confidence * 100)}%</span>
          <span className="text-slate-600">&middot;</span>
          <span>{previewFrame.landmarks.length} landmarks</span>
        </div>
      )}
    </div>
  );
};
