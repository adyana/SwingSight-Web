/**
 * Before/After compare helpers (L3). Pure alignment + delta math so the
 * same logic ports to Android later. Alignment is by P1 (address): each
 * clip maps playback time to a 0..1 progress over its own P1->P8 span,
 * which keeps two swings of different lengths/frame rates in step by
 * swing event rather than by raw clock time.
 */
import type { PersistedSwingSession, SwingAnalysisResult } from '../types/swingAnalysis';

export function phaseTime(analysis: SwingAnalysisResult, id: string): number | null {
  return analysis.phases.find((p) => p.id === id)?.timeSec ?? null;
}

export interface SwingSpan {
  startSec: number;
  endSec: number;
}

/** P1->P8 span, falling back to the trim window when phases are missing. */
export function swingSpan(analysis: SwingAnalysisResult): SwingSpan {
  const start = phaseTime(analysis, 'P1') ?? analysis.trimStartSec;
  const end = phaseTime(analysis, 'P8') ?? analysis.trimEndSec;
  return end > start ? { startSec: start, endSec: end } : { startSec: analysis.trimStartSec, endSec: analysis.trimEndSec };
}

export function progressAt(analysis: SwingAnalysisResult, timeSec: number): number {
  const { startSec, endSec } = swingSpan(analysis);
  if (endSec <= startSec) return 0;
  return Math.min(1, Math.max(0, (timeSec - startSec) / (endSec - startSec)));
}

export function timeAtProgress(analysis: SwingAnalysisResult, progress: number): number {
  const { startSec, endSec } = swingSpan(analysis);
  const p = Math.min(1, Math.max(0, progress));
  return startSec + p * (endSec - startSec);
}

export interface MetricDeltaRow {
  label: string;
  a: number | null;
  b: number | null;
  /** b - a, or null when either side is missing. */
  delta: number | null;
}

const DELTA_DEFS: Array<{ label: string; pick: (s: PersistedSwingSession) => number | null }> = [
  { label: 'Tempo', pick: (s) => s.analysis.metrics.tempoRatio },
  { label: 'Spine Angle (°)', pick: (s) => s.analysis.metrics.spineAngleEstimate },
  { label: 'Shoulder Tilt (°)', pick: (s) => s.analysis.metrics.shoulderTiltEstimate },
  { label: 'Center Shift (%)', pick: (s) => s.analysis.metrics.centerShiftProxy },
  { label: 'Head Movement (%)', pick: (s) => s.analysis.metrics.headMovementProxy },
  { label: 'Backswing (s)', pick: (s) => s.analysis.metrics.backswingTimeSec },
  { label: 'Downswing (s)', pick: (s) => s.analysis.metrics.downswingTimeSec },
  { label: 'Quality', pick: (s) => s.analysis.quality.score },
];

/** Before = earlier session, after = later session (by createdAt). */
export function metricDeltas(before: PersistedSwingSession, after: PersistedSwingSession): MetricDeltaRow[] {
  return DELTA_DEFS.map(({ label, pick }) => {
    const a = pick(before);
    const b = pick(after);
    return { label, a, b, delta: a != null && b != null ? Number((b - a).toFixed(2)) : null };
  });
}

/** Order a pair chronologically: [before, after]. */
export function orderBeforeAfter(
  a: PersistedSwingSession,
  b: PersistedSwingSession,
): [PersistedSwingSession, PersistedSwingSession] {
  return a.createdAt <= b.createdAt ? [a, b] : [b, a];
}
