import { describe, it, expect } from 'vitest';
import type { PoseFrame, PosePoint } from '../../types/swingAnalysis';
import {
  midpoint,
  degrees,
  distance,
  average,
  round,
  usable,
  closestPoseFrame,
  detectPhases,
  calculateMetrics,
  computeQualityScore,
  LEFT_WRIST,
  RIGHT_WRIST,
  LEFT_HIP,
  RIGHT_HIP,
  LEFT_SHOULDER,
  RIGHT_SHOULDER,
  NOSE,
} from '../poseAnalysisUtils';

/* ------------------------------------------------------------------ */
/*  Helpers                                                           */
/* ------------------------------------------------------------------ */

function makePoint(overrides: Partial<PosePoint> = {}): PosePoint {
  return { x: 0.5, y: 0.5, z: 0, visibility: 0.9, ...overrides };
}

/** Same landmarks at 4 timestamps — satisfies the >=4-frame metrics gate. */
function quadFrame(t0: number, overrides: Parameters<typeof makeFrame>[1]): PoseFrame[] {
  return [0, 0.1, 0.2, 0.3].map((dt) => makeFrame(t0 + dt, overrides));
}

function makeFrame(
  timeSec: number,
  landmarkOverrides: Partial<Record<number, Partial<PosePoint>>> = {},
  confidence = 0.9,
): PoseFrame {
  const landmarks: PosePoint[] = Array.from({ length: 25 }, (_, i) => {
    const override = landmarkOverrides[i];
    return override ? makePoint(override) : makePoint({ x: 0.5, y: 0.5, visibility: 0.9 });
  });
  return { timeSec, landmarks, confidence };
}

/* ================================================================== */
/*  Small pure helpers                                                 */
/* ================================================================== */

describe('midpoint', () => {
  it('computes midpoint between two points', () => {
    const result = midpoint(makePoint({ x: 0, y: 0 }), makePoint({ x: 1, y: 1 }));
    expect(result.x).toBe(0.5);
    expect(result.y).toBe(0.5);
  });

  it('returns identical point when both inputs are the same', () => {
    const result = midpoint(makePoint({ x: 0.3, y: 0.7 }), makePoint({ x: 0.3, y: 0.7 }));
    expect(result.x).toBe(0.3);
    expect(result.y).toBe(0.7);
  });
});

describe('degrees', () => {
  it('returns 0 for horizontal line', () => {
    expect(degrees({ x: 0, y: 0 }, { x: 1, y: 0 })).toBe(0);
  });

  it('returns 90 for vertical-down line', () => {
    expect(degrees({ x: 0, y: 0 }, { x: 0, y: 1 })).toBe(90);
  });

  it('returns -90 for vertical-up line', () => {
    expect(degrees({ x: 0, y: 0 }, { x: 0, y: -1 })).toBe(-90);
  });
});

describe('distance', () => {
  it('computes euclidean distance', () => {
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
  });

  it('returns 0 for identical points', () => {
    expect(distance({ x: 1, y: 1 }, { x: 1, y: 1 })).toBe(0);
  });
});

describe('average', () => {
  it('returns mean of array', () => {
    expect(average([1, 2, 3])).toBe(2);
  });

  it('returns null for empty array', () => {
    expect(average([])).toBeNull();
  });

  it('handles single element', () => {
    expect(average([42])).toBe(42);
  });
});

describe('round', () => {
  it('rounds to specified precision', () => {
    expect(round(1.2345, 2)).toBe(1.23);
    expect(round(1.2345, 0)).toBe(1);
  });

  it('returns null for null input', () => {
    expect(round(null)).toBeNull();
  });
});

/* ================================================================== */
/*  usable / closestPoseFrame                                         */
/* ================================================================== */

describe('usable', () => {
  it('returns true when all landmarks meet visibility threshold', () => {
    const frame = makeFrame(0, {
      [LEFT_WRIST]: { visibility: 0.8 },
      [RIGHT_WRIST]: { visibility: 0.7 },
      [LEFT_HIP]: { visibility: 0.6 },
      [RIGHT_HIP]: { visibility: 0.9 },
    });
    expect(usable(frame, [LEFT_WRIST, RIGHT_WRIST, LEFT_HIP, RIGHT_HIP])).toBe(true);
  });

  it('returns false when one landmark is below threshold', () => {
    const frame = makeFrame(0, {
      [LEFT_WRIST]: { visibility: 0.8 },
      [RIGHT_WRIST]: { visibility: 0.3 },
    });
    expect(usable(frame, [LEFT_WRIST, RIGHT_WRIST])).toBe(false);
  });

  it('returns false when a landmark index does not exist', () => {
    const frame = makeFrame(0);
    expect(usable(frame, [33])).toBe(false);
  });

  it('returns true for empty index list', () => {
    expect(usable(makeFrame(0), [])).toBe(true);
  });
});

describe('closestPoseFrame', () => {
  it('returns exact match when time matches', () => {
    const frames = [makeFrame(0.0), makeFrame(0.5), makeFrame(1.0)];
    expect(closestPoseFrame(frames, 0.5).timeSec).toBe(0.5);
  });

  it('returns nearest frame when no exact match', () => {
    const frames = [makeFrame(0.0), makeFrame(0.5), makeFrame(1.0)];
    expect(closestPoseFrame(frames, 0.6).timeSec).toBe(0.5);
  });

  it('handles single frame array', () => {
    expect(closestPoseFrame([makeFrame(0.7)], 5.0).timeSec).toBe(0.7);
  });
});

/* ================================================================== */
/*  Phase detection edge cases                                         */
/* ================================================================== */

describe('detectPhases', () => {
  it('returns empty array for empty frames', () => {
    expect(detectPhases([], 2.0)).toEqual([]);
  });

  it('returns empty array when all frames have low-visibility landmarks', () => {
    const frames = [makeFrame(0.0, { [LEFT_WRIST]: { visibility: 0.1 } })];
    expect(detectPhases(frames, 2.0)).toEqual([]);
  });

  it('returns 6 phases for a valid swing with enough frames', () => {
    const f0 = makeFrame(0.0, {
      [LEFT_WRIST]: { x: 0.3, y: 0.8 }, [RIGHT_WRIST]: { x: 0.7, y: 0.8 },
      [LEFT_HIP]: { x: 0.4, y: 0.6 }, [RIGHT_HIP]: { x: 0.6, y: 0.6 },
    });
    const f1 = makeFrame(0.3, {
      [LEFT_WRIST]: { x: 0.35, y: 0.6 }, [RIGHT_WRIST]: { x: 0.65, y: 0.6 },
      [LEFT_HIP]: { x: 0.45, y: 0.55 }, [RIGHT_HIP]: { x: 0.55, y: 0.55 },
    });
    const f2 = makeFrame(0.5, {
      [LEFT_WRIST]: { x: 0.45, y: 0.3 }, [RIGHT_WRIST]: { x: 0.55, y: 0.3 },
      [LEFT_HIP]: { x: 0.45, y: 0.5 }, [RIGHT_HIP]: { x: 0.55, y: 0.5 },
    });
    const f3 = makeFrame(0.7, {
      [LEFT_WRIST]: { x: 0.47, y: 0.5 }, [RIGHT_WRIST]: { x: 0.53, y: 0.5 },
      [LEFT_HIP]: { x: 0.47, y: 0.5 }, [RIGHT_HIP]: { x: 0.53, y: 0.5 },
    });
    const f4 = makeFrame(1.0, {
      [LEFT_WRIST]: { x: 0.48, y: 0.8 }, [RIGHT_WRIST]: { x: 0.52, y: 0.8 },
      [LEFT_HIP]: { x: 0.48, y: 0.6 }, [RIGHT_HIP]: { x: 0.52, y: 0.6 },
    });
    const f5 = makeFrame(1.2, {
      [LEFT_WRIST]: { x: 0.4, y: 0.4 }, [RIGHT_WRIST]: { x: 0.6, y: 0.4 },
      [LEFT_HIP]: { x: 0.45, y: 0.55 }, [RIGHT_HIP]: { x: 0.55, y: 0.55 },
    });
    const phases = detectPhases([f0, f1, f2, f3, f4, f5], 1.2);
    expect(phases).toHaveLength(6);
    expect(phases.map((p) => p.id)).toEqual(['P1', 'P2', 'P4', 'P5', 'P7', 'P8']);
  });

  it('P4 is the frame with lowest wrist Y', () => {
    const f0 = makeFrame(0.0, { [LEFT_WRIST]: { y: 0.7 }, [RIGHT_WRIST]: { y: 0.7 } });
    const f1 = makeFrame(0.3, { [LEFT_WRIST]: { y: 0.3 }, [RIGHT_WRIST]: { y: 0.3 } });
    const f2 = makeFrame(0.6, { [LEFT_WRIST]: { y: 0.6 }, [RIGHT_WRIST]: { y: 0.6 } });
    const f3 = makeFrame(0.8, { [LEFT_WRIST]: { y: 0.65 }, [RIGHT_WRIST]: { y: 0.65 } });
    const f4 = makeFrame(0.9, { [LEFT_WRIST]: { y: 0.7 }, [RIGHT_WRIST]: { y: 0.7 } });
    const f5 = makeFrame(1.0, { [LEFT_WRIST]: { y: 0.75 }, [RIGHT_WRIST]: { y: 0.75 } });
    const p4 = detectPhases([f0, f1, f2, f3, f4, f5], 1.0).find((p) => p.id === 'P4');
    expect(p4?.timeSec).toBe(0.3);
  });

  it('P1 is the first valid frame', () => {
    const frames = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6].map((t) => makeFrame(t));
    const phases = detectPhases(frames, 1.0);
    expect(phases.find((p) => p.id === 'P1')?.timeSec).toBe(0.1);
  });

  it('confidence values are clamped to 0.95', () => {
    const phases = detectPhases([makeFrame(0.0, {}, 0.99)], 1.0);
    phases.forEach((p) => expect(p.confidence).toBeLessThanOrEqual(0.95));
  });
});

/* ================================================================== */
/*  Metrics calculation edge cases                                     */
/* ================================================================== */

describe('calculateMetrics', () => {
  it('returns all nulls for empty frames', () => {
    const m = calculateMetrics([], []);
    expect(m.spineAngleEstimate).toBeNull();
    expect(m.shoulderTiltEstimate).toBeNull();
    expect(m.centerShiftProxy).toBeNull();
    expect(m.headMovementProxy).toBeNull();
    expect(m.backswingTimeSec).toBeNull();
    expect(m.downswingTimeSec).toBeNull();
    expect(m.tempoRatio).toBeNull();
  });

  it('spineAngleEstimate is tilt from vertical: upright golfer ≈ 0°', () => {
    const frames = quadFrame(0.0, {
      [LEFT_SHOULDER]: { x: 0.4, y: 0.3 },
      [RIGHT_SHOULDER]: { x: 0.6, y: 0.3 },
      [LEFT_HIP]: { x: 0.45, y: 0.6 },
      [RIGHT_HIP]: { x: 0.55, y: 0.6 },
    });
    // Regression guard: raw hip→shoulder atan2 is −90° here; the estimate
    // must be converted to tilt-from-vertical (0° upright).
    expect(calculateMetrics(frames, []).spineAngleEstimate).toBe(0);
  });

  it('spineAngleEstimate reflects forward lean (≈30° at address)', () => {
    const frames = quadFrame(0.0, {
      [LEFT_SHOULDER]: { x: 0.55, y: 0.32 },
      [RIGHT_SHOULDER]: { x: 0.75, y: 0.32 },
      [LEFT_HIP]: { x: 0.45, y: 0.6 },
      [RIGHT_HIP]: { x: 0.55, y: 0.6 },
    });
    const tilt = calculateMetrics(frames, []).spineAngleEstimate;
    expect(tilt).not.toBeNull();
    expect(tilt!).toBeGreaterThan(24);
    expect(tilt!).toBeLessThan(34);
    expect(tilt!).toBeGreaterThan(0);
  });

  it('metrics use the P1 phase frame, not frames[0]', () => {
    const junk = makeFrame(0.0, {
      [LEFT_SHOULDER]: { x: 0.4, y: 0.3 },
      [RIGHT_SHOULDER]: { x: 0.6, y: 0.3 },
      [LEFT_HIP]: { x: 0.45, y: 0.6 },
      [RIGHT_HIP]: { x: 0.55, y: 0.6 },
    });
    const address = makeFrame(1.0, {
      [LEFT_SHOULDER]: { x: 0.55, y: 0.32 },
      [RIGHT_SHOULDER]: { x: 0.75, y: 0.32 },
      [LEFT_HIP]: { x: 0.45, y: 0.6 },
      [RIGHT_HIP]: { x: 0.55, y: 0.6 },
    });
    const phases = [{ id: 'P1' as const, name: 'Address', timeSec: 1.0, confidence: 0.9 }];
    const address2 = makeFrame(1.1, {
      [LEFT_SHOULDER]: { x: 0.55, y: 0.32 }, [RIGHT_SHOULDER]: { x: 0.75, y: 0.32 },
      [LEFT_HIP]: { x: 0.45, y: 0.6 }, [RIGHT_HIP]: { x: 0.55, y: 0.6 },
    });
    const address3 = makeFrame(1.2, {
      [LEFT_SHOULDER]: { x: 0.55, y: 0.32 }, [RIGHT_SHOULDER]: { x: 0.75, y: 0.32 },
      [LEFT_HIP]: { x: 0.45, y: 0.6 }, [RIGHT_HIP]: { x: 0.55, y: 0.6 },
    });
    const m = calculateMetrics([junk, address, address2, address3], phases);
    // Bent-over address posture from the P1 frame, not the upright junk frame.
    expect(m.spineAngleEstimate).not.toBeNull();
    expect(m.spineAngleEstimate!).toBeGreaterThan(20);
  });

  it('shoulderTiltEstimate is the shoulder-line angle from horizontal', () => {
    const frames = quadFrame(0.0, {
      [LEFT_SHOULDER]: { x: 0.5, y: 0.3 },
      [RIGHT_SHOULDER]: { x: 0.5, y: 0.5 },
    });
    // Vertical shoulder line (same x, Δy=0.2) = 90° from horizontal.
    expect(calculateMetrics(frames, []).shoulderTiltEstimate).toBe(90);
  });

  it('shoulderTiltEstimate is 0 when shoulders are level', () => {
    const frames = quadFrame(0.0, {
      [LEFT_SHOULDER]: { x: 0.4, y: 0.4 },
      [RIGHT_SHOULDER]: { x: 0.6, y: 0.4 },
    });
    expect(calculateMetrics(frames, []).shoulderTiltEstimate).toBe(0);
  });

  it('centerShiftProxy and headMovementProxy require P7 phase', () => {
    const frame = makeFrame(0.0, {
      [LEFT_HIP]: { x: 0.4, y: 0.6 }, [RIGHT_HIP]: { x: 0.6, y: 0.6 },
      [NOSE]: { x: 0.5, y: 0.1 },
    });
    const frames = [0, 0.1, 0.2, 0.3].map((t) => {
      const f = makeFrame(t, {});
      f.landmarks[LEFT_HIP] = { x: 0.4, y: 0.6, z: 0, visibility: 0.9 };
      f.landmarks[RIGHT_HIP] = { x: 0.6, y: 0.6, z: 0, visibility: 0.9 };
      f.landmarks[NOSE] = { x: 0.5, y: 0.1, z: 0, visibility: 0.9 };
      return f;
    });
    void frame;
    const m = calculateMetrics(frames, []);
    expect(m.centerShiftProxy).toBeNull();
    expect(m.headMovementProxy).toBeNull();
  });

  it('tempo ratio is computed from P1/P4/P7 phases', () => {
    const addressFrame = makeFrame(0.0, {
      [LEFT_SHOULDER]: { x: 0.4, y: 0.3 }, [RIGHT_SHOULDER]: { x: 0.6, y: 0.3 },
      [LEFT_HIP]: { x: 0.45, y: 0.6 }, [RIGHT_HIP]: { x: 0.55, y: 0.6 },
    });
    const topFrame = makeFrame(1.0, {
      [LEFT_SHOULDER]: { x: 0.4, y: 0.3 }, [RIGHT_SHOULDER]: { x: 0.6, y: 0.3 },
      [LEFT_HIP]: { x: 0.45, y: 0.6 }, [RIGHT_HIP]: { x: 0.55, y: 0.6 },
    });
    const impactFrame = makeFrame(1.3, {
      [LEFT_SHOULDER]: { x: 0.4, y: 0.3 }, [RIGHT_SHOULDER]: { x: 0.6, y: 0.3 },
      [LEFT_HIP]: { x: 0.45, y: 0.6 }, [RIGHT_HIP]: { x: 0.55, y: 0.6 },
      [LEFT_WRIST]: { x: 0.48, y: 0.58 }, [RIGHT_WRIST]: { x: 0.52, y: 0.58 },
      [NOSE]: { x: 0.5, y: 0.1 },
    });
    const phases = [
      { id: 'P1' as const, name: 'Address', timeSec: 0.0, confidence: 0.9 },
      { id: 'P4' as const, name: 'Top', timeSec: 1.0, confidence: 0.9 },
      { id: 'P7' as const, name: 'Impact', timeSec: 1.3, confidence: 0.9 },
      { id: 'P8' as const, name: 'Finish', timeSec: 1.5, confidence: 0.9 },
    ];
    const midFrame = makeFrame(0.65, {
      [LEFT_SHOULDER]: { x: 0.4, y: 0.3 }, [RIGHT_SHOULDER]: { x: 0.6, y: 0.3 },
      [LEFT_HIP]: { x: 0.45, y: 0.6 }, [RIGHT_HIP]: { x: 0.55, y: 0.6 },
    });
    const m = calculateMetrics([addressFrame, midFrame, topFrame, impactFrame], phases);
    expect(m.backswingTimeSec).toBe(1.0);
    expect(m.downswingTimeSec).toBe(0.3);
    expect(m.tempoRatio).toBeCloseTo(3.33, 1);
  });
});


/* ================================================================== */
/*  Sanity gates (added after real-video validation, 2026-12-15)       */
/* ================================================================== */

describe('sanity gates', () => {
  const goodLandmarks = {
    [LEFT_SHOULDER]: { x: 0.55, y: 0.32 },
    [RIGHT_SHOULDER]: { x: 0.75, y: 0.32 },
    [LEFT_HIP]: { x: 0.45, y: 0.6 },
    [RIGHT_HIP]: { x: 0.55, y: 0.6 },
    [LEFT_WRIST]: { x: 0.5, y: 0.5 },
    [RIGHT_WRIST]: { x: 0.6, y: 0.5 },
  };

  it('detectPhases returns [] with fewer than 6 usable frames', () => {
    const frames = quadFrame(0, goodLandmarks);
    expect(detectPhases(frames, 1.0)).toEqual([]);
  });

  it('calculateMetrics returns all nulls with fewer than 4 frames', () => {
    const frames = [makeFrame(0, goodLandmarks), makeFrame(0.5, goodLandmarks)];
    const m = calculateMetrics(frames, []);
    expect(m.spineAngleEstimate).toBeNull();
    expect(m.tempoRatio).toBeNull();
  });

  it('implausible tempo ratios are nulled (0.63 and 522 from validation)', () => {
    const frames = quadFrame(0, goodLandmarks);
    const mkPhases = (p4: number, p7: number) => [
      { id: 'P1' as const, name: 'Address', timeSec: 0, confidence: 0.9 },
      { id: 'P4' as const, name: 'Top', timeSec: p4, confidence: 0.9 },
      { id: 'P7' as const, name: 'Impact', timeSec: p7, confidence: 0.9 },
    ];
    // backswing 0.63s / downswing 1.0s = 0.63 (inverted phases)
    expect(calculateMetrics(frames, mkPhases(0.63, 1.63)).tempoRatio).toBeNull();
    // backswing 5.22s / downswing 0.01s = 522 (degenerate downswing)
    const huge = calculateMetrics(frames, mkPhases(5.22, 5.23));
    expect(huge.tempoRatio).toBeNull();
    // sanity: a real 3.0 tempo passes through
    expect(calculateMetrics(frames, mkPhases(1.2, 1.6)).tempoRatio).toBeCloseTo(3.0, 1);
  });

  it('spine tilt beyond 55° is nulled as implausible landmark noise', () => {
    // Shoulders almost level with hips horizontally displaced → tilt ≈ 80°.
    const frames = quadFrame(0, {
      [LEFT_SHOULDER]: { x: 0.75, y: 0.55 },
      [RIGHT_SHOULDER]: { x: 0.95, y: 0.55 },
      [LEFT_HIP]: { x: 0.45, y: 0.6 },
      [RIGHT_HIP]: { x: 0.55, y: 0.6 },
    });
    expect(calculateMetrics(frames, []).spineAngleEstimate).toBeNull();
  });
});

describe('computeQualityScore', () => {
  it('full coverage + confidence scores high', () => {
    expect(computeQualityScore(1, 1)).toBe(100);
    expect(computeQualityScore(0.9, 0.85)).toBe(88);
  });

  it('sparse detection is capped below "good" bands', () => {
    expect(computeQualityScore(0.62, 0.95)).toBeLessThanOrEqual(69);
    expect(computeQualityScore(0.3, 0.95)).toBeLessThanOrEqual(49);
  });
});
