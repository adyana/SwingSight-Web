/**
 * Pure helper functions for video-based pose analysis.
 *
 * Extracted from the hook so they can be unit-tested independently of
 * browser APIs, MediaPipe, and React state.
 */
import type { DetectedSwingPhase, PoseFrame, PosePoint, SwingAnalysisMetrics } from '../types/swingAnalysis';

export const SAMPLE_FPS = 15;
export const MIN_VISIBILITY = 0.5;

// Landmark indices (MediaPipe Pose 33-point model)
export const NOSE = 0;
export const LEFT_SHOULDER = 11;
export const RIGHT_SHOULDER = 12;
export const LEFT_WRIST = 15;
export const RIGHT_WRIST = 16;
export const LEFT_HIP = 23;
export const RIGHT_HIP = 24;

/* ------------------------------------------------------------------ */
/*  Small pure helpers                                                 */
/* ------------------------------------------------------------------ */

export const midpoint = (a: PosePoint, b: PosePoint): { x: number; y: number } => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});

export const degrees = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
  (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;

export const distance = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
  Math.hypot(a.x - b.x, a.y - b.y);

export const average = (values: number[]): number | null =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

export const round = (value: number | null, precision = 1): number | null =>
  value === null ? null : Number(value.toFixed(precision));

/** Returns true when every landmark index meets the MIN_VISIBILITY threshold. */
export function usable(frame: PoseFrame, indexes: number[]): boolean {
  return indexes.every((index) => frame.landmarks[index]?.visibility >= MIN_VISIBILITY);
}

/** Return the frame closest to the given time (seconds). */
export function closestPoseFrame(frames: PoseFrame[], timeSec: number): PoseFrame {
  return frames.reduce(
    (closest, frame) =>
      Math.abs(frame.timeSec - timeSec) < Math.abs(closest.timeSec - timeSec) ? frame : closest,
    frames[0],
  );
}

/* ------------------------------------------------------------------ */
/*  Phase detection                                                    */
/* ------------------------------------------------------------------ */

export function detectPhases(frames: PoseFrame[], trimEndSec: number): DetectedSwingPhase[] {
  const valid = frames.filter((frame) =>
    usable(frame, [LEFT_WRIST, RIGHT_WRIST, LEFT_HIP, RIGHT_HIP]),
  );
  if (!valid.length) return [];

  const address = valid[0];

  // P4: Top of backswing — frame with lowest average wrist Y (highest in image)
  const top = valid.reduce((best, frame) => {
    const wristY = (frame.landmarks[LEFT_WRIST].y + frame.landmarks[RIGHT_WRIST].y) / 2;
    const bestY = (best.landmarks[LEFT_WRIST].y + best.landmarks[RIGHT_WRIST].y) / 2;
    return wristY < bestY ? frame : best;
  }, valid[0]);

  // P2: Takeaway — first frame where wrists have risen ~25% of the way from address to top
  const addressWristY = (address.landmarks[LEFT_WRIST].y + address.landmarks[RIGHT_WRIST].y) / 2;
  const topWristY = (top.landmarks[LEFT_WRIST].y + top.landmarks[RIGHT_WRIST].y) / 2;
  const wristRange = addressWristY - topWristY; // positive because top is higher (lower Y)
  const takeawayThreshold = addressWristY - wristRange * 0.25;
  const takeaway = valid.find((frame) => {
    if (frame.timeSec <= address.timeSec) return false;
    const wy = (frame.landmarks[LEFT_WRIST].y + frame.landmarks[RIGHT_WRIST].y) / 2;
    return wy <= takeawayThreshold;
  }) ?? valid[Math.min(1, valid.length - 1)];

  // P7: Impact — after top, frame where wrists are closest to hips (shaft parallel to ground moment)
  const afterTop = valid.filter((frame) => frame.timeSec >= top.timeSec);
  const impact = afterTop.reduce(
    (best, frame) => {
      const wrists = midpoint(frame.landmarks[LEFT_WRIST], frame.landmarks[RIGHT_WRIST]);
      const hips = midpoint(frame.landmarks[LEFT_HIP], frame.landmarks[RIGHT_HIP]);
      const bestWrists = midpoint(best.landmarks[LEFT_WRIST], best.landmarks[RIGHT_WRIST]);
      const bestHips = midpoint(best.landmarks[LEFT_HIP], best.landmarks[RIGHT_HIP]);
      return distance(wrists, hips) < distance(bestWrists, bestHips) ? frame : best;
    },
    afterTop[0] ?? top,
  );

  // P5: Transition — frame right after top where wrists start descending (first frame after top
  // where wrist Y increases relative to top, indicating direction reversal)
  const transition = valid.find((frame) => {
    if (frame.timeSec <= top.timeSec) return false;
    const wy = (frame.landmarks[LEFT_WRIST].y + frame.landmarks[RIGHT_WRIST].y) / 2;
    return wy > topWristY + wristRange * 0.03;
  }) ?? afterTop[0] ?? top;

  const finish = closestPoseFrame(
    valid,
    Math.min(trimEndSec, impact.timeSec + Math.max(0.2, (trimEndSec - impact.timeSec) * 0.6)),
  );

  const confidence = (frame: PoseFrame) => Number(Math.min(0.95, frame.confidence).toFixed(2));

  // Build P2 and P5 phase names
  const p2Name = 'Takeaway estimate';
  const p5Name = 'Transition estimate';

  return [
    { id: 'P1', name: 'Address / first detected frame', timeSec: address.timeSec, confidence: confidence(address) },
    { id: 'P2', name: p2Name, timeSec: takeaway.timeSec, confidence: confidence(takeaway) },
    { id: 'P4', name: 'Top of backswing estimate', timeSec: top.timeSec, confidence: confidence(top) },
    { id: 'P5', name: p5Name, timeSec: transition.timeSec, confidence: confidence(transition) },
    { id: 'P7', name: 'Impact estimate', timeSec: impact.timeSec, confidence: confidence(impact) },
    { id: 'P8', name: 'Finish estimate', timeSec: finish.timeSec, confidence: confidence(finish) },
  ];
}

/* ------------------------------------------------------------------ */
/*  Biomechanical metrics                                              */
/* ------------------------------------------------------------------ */

export function calculateMetrics(
  frames: PoseFrame[],
  phases: DetectedSwingPhase[],
): SwingAnalysisMetrics {
  const empty: SwingAnalysisMetrics = {
    spineAngleEstimate: null, shoulderTiltEstimate: null, centerShiftProxy: null,
    headMovementProxy: null, backswingTimeSec: null, downswingTimeSec: null, tempoRatio: null,
  };
  if (!frames.length) return empty;

  const addressFrame = frames[0];
  const lShoulder = addressFrame.landmarks[LEFT_SHOULDER];
  const rShoulder = addressFrame.landmarks[RIGHT_SHOULDER];
  const lHip = addressFrame.landmarks[LEFT_HIP];
  const rHip = addressFrame.landmarks[RIGHT_HIP];

  const shoulderMid = midpoint(lShoulder, rShoulder);
  const hipMid = midpoint(lHip, rHip);
  const spineAngleEstimate = round(degrees(hipMid, shoulderMid), 1);
  const shoulderTiltEstimate = round(Math.abs((rShoulder.y - lShoulder.y) * 100), 1);

  const impactPhase = phases.find((p) => p.id === 'P7');
  let centerShiftProxy: number | null = null;
  let headMovementProxy: number | null = null;
  if (impactPhase) {
    const impactFrame = frames.reduce(
      (best, f) => (Math.abs(f.timeSec - impactPhase.timeSec) < Math.abs(best.timeSec - impactPhase.timeSec) ? f : best),
      frames[0],
    );
    const impactHips = midpoint(impactFrame.landmarks[LEFT_HIP], impactFrame.landmarks[RIGHT_HIP]);
    const addressHips = midpoint(addressFrame.landmarks[LEFT_HIP], addressFrame.landmarks[RIGHT_HIP]);
    centerShiftProxy = round((impactHips.x - addressHips.x) * 100, 2);
    headMovementProxy = round(distance(addressFrame.landmarks[NOSE], impactFrame.landmarks[NOSE]) * 100, 2);
  }

  const p4 = phases.find((p) => p.id === 'P4');
  const p7 = impactPhase;
  const backswingTimeSec = p4 && p4.timeSec > addressFrame.timeSec ? round(p4.timeSec - addressFrame.timeSec, 2) : null;
  const downswingTimeSec = p7 && p4 ? round(p7.timeSec - p4.timeSec, 2) : null;

  return {
    spineAngleEstimate, shoulderTiltEstimate, centerShiftProxy, headMovementProxy,
    backswingTimeSec, downswingTimeSec,
    tempoRatio: backswingTimeSec && downswingTimeSec ? round(backswingTimeSec / downswingTimeSec, 2) : null,
  };
}
