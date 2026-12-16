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
  // Too few usable frames to locate six swing events — return no phases
  // rather than fabricating timings from noise (real-video validation).
  if (valid.length < 6) return [];

  // First-swing windowing (L1): the legacy global wrist-Y minimum locks
  // P4 onto a previous swing's finish at clip start (hands already high)
  // or a later swing/finish that rises higher than the first swing's top
  // — real-video validation saw P4 at 0.00s with tempo gated out. Instead,
  // scan in time order for the first prominent wrist rise: a local wrist-Y
  // minimum (top candidate) whose preceding trough (address candidate,
  // deepest wrist Y before it) is at least 35% of the clip's whole wrist-Y
  // range below it. Small waggles fail the prominence test; a clip that
  // starts mid-followthrough simply descends to its address trough first.
  // No such swing pattern -> fall back to the legacy global behaviour.
  const wristYs = valid.map(
    (frame) => (frame.landmarks[LEFT_WRIST].y + frame.landmarks[RIGHT_WRIST].y) / 2,
  );
  const wristMinY = Math.min(...wristYs);
  const wristRangeGlobal = Math.max(...wristYs) - wristMinY;

  const firstSwing = ((): { addressIdx: number; topIdx: number } | null => {
    if (wristRangeGlobal < 0.05) return null; // too little wrist travel to window
    for (let i = 1; i < valid.length - 1; i++) {
      const isLocalMin =
        wristYs[i] <= wristYs[i - 1] &&
        wristYs[i] <= wristYs[i + 1] &&
        (wristYs[i] < wristYs[i - 1] || wristYs[i] < wristYs[i + 1]);
      if (!isLocalMin) continue;
      let troughIdx = 0;
      for (let j = 1; j <= i; j++) {
        if (wristYs[j] > wristYs[troughIdx]) troughIdx = j;
      }
      if (wristYs[troughIdx] - wristYs[i] >= wristRangeGlobal * 0.35) {
        return { addressIdx: troughIdx, topIdx: i };
      }
    }
    return null;
  })();

  const addressIdx = firstSwing?.addressIdx ?? 0;
  const topIdx = firstSwing?.topIdx ?? wristYs.indexOf(wristMinY);
  const address = valid[addressIdx];
  const top = valid[topIdx];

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

  // P7: Impact — after top, frame where wrists are closest to hips (shaft parallel to ground moment).
  // Windowed to the first swing: the search ends once followthrough has
  // lifted the wrists 35% of the global range back up from their post-top
  // low point, so a later swing's impact cannot win the closest-distance
  // test. Legacy fallback (no first swing found) searches to clip end.
  let impactEndIdx = valid.length - 1;
  if (firstSwing) {
    let postTopMaxY = wristYs[topIdx];
    for (let j = topIdx + 1; j < valid.length; j++) {
      if (wristYs[j] >= postTopMaxY) {
        postTopMaxY = wristYs[j];
      } else if (postTopMaxY - wristYs[j] >= wristRangeGlobal * 0.35) {
        impactEndIdx = j;
        break;
      }
    }
  }
  const afterTop = valid.slice(topIdx, impactEndIdx + 1);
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
    valid.slice(0, impactEndIdx + 1),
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
  // Fewer than 4 detected frames cannot support any estimate — return nulls
  // instead of single-frame noise (real-video validation).
  if (frames.length < 4) return empty;

  // Address frame = the detected P1 phase frame when available (frames[0]
  // may be pre-swing warm-up with a different posture); fall back to first.
  const p1Phase = phases.find((p) => p.id === 'P1');
  const addressFrame = p1Phase
    ? frames.reduce(
        (best, f) => (Math.abs(f.timeSec - p1Phase.timeSec) < Math.abs(best.timeSec - p1Phase.timeSec) ? f : best),
        frames[0],
      )
    : frames[0];
  const lShoulder = addressFrame.landmarks[LEFT_SHOULDER];
  const rShoulder = addressFrame.landmarks[RIGHT_SHOULDER];
  const lHip = addressFrame.landmarks[LEFT_HIP];
  const rHip = addressFrame.landmarks[RIGHT_HIP];

  const shoulderMid = midpoint(lShoulder, rShoulder);
  const hipMid = midpoint(lHip, rHip);
  // Spine tilt is measured FROM VERTICAL (0° = upright, ~30° = typical
  // address posture), matching how BiomechanicsTelemetry.addressSpine and
  // coaching references define it. The raw hip→shoulder image angle is
  // ~−90° for an upright golfer, so convert: tilt = 90° − |image angle|.
  const spineTiltDeg = 90 - Math.abs(degrees(hipMid, shoulderMid));
  // Plausibility gate: address spine tilt from vertical beyond 55° means the
  // landmarks are almost certainly wrong (no address posture leans that far;
  // validation saw 79° on a tiny-subject clip). Report null, not nonsense.
  const spineAngleEstimate =
    usable(addressFrame, [LEFT_SHOULDER, RIGHT_SHOULDER, LEFT_HIP, RIGHT_HIP]) && spineTiltDeg <= 55
      ? round(Math.max(0, Math.min(90, spineTiltDeg)), 1)
      : null;
  // Shoulder tilt is the shoulder line's angle from horizontal, in degrees.
  const shoulderTiltEstimate = usable(addressFrame, [LEFT_SHOULDER, RIGHT_SHOULDER])
    ? round(
        (Math.atan2(Math.abs(rShoulder.y - lShoulder.y), Math.abs(rShoulder.x - lShoulder.x)) * 180) / Math.PI,
        1,
      )
    : null;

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

  // Tempo plausibility gate: real golf tempo (including slow-motion footage,
  // which scales both halves equally) sits roughly between 1.2:1 and 6:1.
  // Ratios outside that range mean the phase heuristic locked onto the wrong
  // events (validation saw 0.55, 0.63 and 522.33) — report null instead.
  const rawTempo =
    backswingTimeSec && downswingTimeSec ? backswingTimeSec / downswingTimeSec : null;
  const tempoRatio =
    rawTempo != null && rawTempo >= 1.2 && rawTempo <= 6.0 ? round(rawTempo, 2) : null;

  return {
    spineAngleEstimate, shoulderTiltEstimate, centerShiftProxy, headMovementProxy,
    backswingTimeSec, downswingTimeSec,
    tempoRatio,
  };
}

/**
 * Overall analysis quality score (0–100) from detection coverage and mean
 * landmark confidence, capped so sparse detection cannot score "good":
 * coverage <50% caps at 49, <70% caps at 69.
 */
export function computeQualityScore(detectionRate: number, averageConfidence: number): number {
  let score = Math.round(Math.min(100, detectionRate * 60 + averageConfidence * 40));
  if (detectionRate < 0.5) score = Math.min(score, 49);
  else if (detectionRate < 0.7) score = Math.min(score, 69);
  return score;
}
