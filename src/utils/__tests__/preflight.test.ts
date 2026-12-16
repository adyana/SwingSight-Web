import { describe, it, expect } from 'vitest';
import type { PoseFrame, PosePoint } from '../../types/swingAnalysis';
import {
  estimateGolferHeightFraction,
  assessImageStats,
  buildPreflightVerdict,
  FRAMING_LANDMARKS,
} from '../preflight';

function point(y: number, visibility = 0.9): PosePoint {
  return { x: 0.5, y, z: 0, visibility };
}

/** Frame whose core landmarks span [topY, bottomY] of frame height. */
function frameWithSpan(timeSec: number, topY: number, bottomY: number): PoseFrame {
  const landmarks: PosePoint[] = Array.from({ length: 33 }, () => point(0.5));
  for (const index of FRAMING_LANDMARKS) {
    landmarks[index] = index % 2 === 0 ? point(topY) : point(bottomY);
  }
  return { timeSec, landmarks, confidence: 0.9 };
}

describe('estimateGolferHeightFraction', () => {
  it('returns the median span across usable frames', () => {
    const frames = [
      frameWithSpan(0, 0.2, 0.8),
      frameWithSpan(0.5, 0.3, 0.85),
      frameWithSpan(1.0, 0.25, 0.75),
      frameWithSpan(1.5, 0.1, 0.9),
    ];
    // Spans: 0.6, 0.55, 0.5, 0.8 -> median (sorted idx 2) = 0.6
    expect(estimateGolferHeightFraction(frames)).toBeCloseTo(0.6, 10);
  });

  it('returns null with fewer than 3 usable frames', () => {
    const frames = [frameWithSpan(0, 0.2, 0.8), frameWithSpan(0.5, 0.2, 0.8)];
    expect(estimateGolferHeightFraction(frames)).toBeNull();
  });

  it('ignores frames below the visibility threshold', () => {
    const bad = frameWithSpan(0, 0.2, 0.8);
    bad.landmarks[27] = point(0.5, 0.1); // ankle invisible
    const frames = [bad, frameWithSpan(1, 0.4, 0.6), frameWithSpan(2, 0.4, 0.6), frameWithSpan(3, 0.4, 0.6)];
    expect(estimateGolferHeightFraction(frames)).toBeCloseTo(0.2, 10);
  });
});

function rgbaFrame(width: number, height: number, fill: (x: number, y: number) => number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      const v = fill(x, y);
      data[o] = v; data[o + 1] = v; data[o + 2] = v; data[o + 3] = 255;
    }
  }
  return data;
}

describe('assessImageStats', () => {
  it('reports near-zero luminance for black and near-one for white', () => {
    expect(assessImageStats(rgbaFrame(8, 8, () => 0), 8, 8).meanLuminance).toBe(0);
    expect(assessImageStats(rgbaFrame(8, 8, () => 255), 8, 8).meanLuminance).toBeCloseTo(1, 10);
  });

  it('sharp checkerboard has far higher blur variance than a flat frame', () => {
    const sharp = assessImageStats(rgbaFrame(32, 32, (x, y) => ((x + y) % 2 ? 255 : 0)), 32, 32);
    const flat = assessImageStats(rgbaFrame(32, 32, () => 128), 32, 32);
    expect(flat.blurVariance).toBe(0);
    expect(sharp.blurVariance).toBeGreaterThan(1000);
  });

  it('degenerate dimensions return zeros instead of throwing', () => {
    expect(assessImageStats(new Uint8ClampedArray(0), 0, 0)).toEqual({ meanLuminance: 0, blurVariance: 0 });
  });
});

describe('buildPreflightVerdict', () => {
  const base = { meanLuminance: 0.4, blurVariance: 500, framesWithPose: 10, framesSampled: 10 };

  it('passes a well-framed, lit, sharp clip', () => {
    const v = buildPreflightVerdict({ ...base, heightFraction: 0.55 });
    expect(v.tier).toBe('pass');
    expect(v.messages).toEqual([]);
    expect(v.poseCoverage).toBe(1);
  });

  it('warns (not strong) between 15% and 25% framing', () => {
    const v = buildPreflightVerdict({ ...base, heightFraction: 0.2 });
    expect(v.tier).toBe('warn');
    expect(v.messages[0]).toContain('20%');
  });

  it('strong-warns below 15% framing (man-practice class)', () => {
    const v = buildPreflightVerdict({ ...base, heightFraction: 0.12 });
    expect(v.tier).toBe('strong-warn');
  });

  it('strong-warns when no usable pose was found', () => {
    expect(buildPreflightVerdict({ ...base, heightFraction: null, framesWithPose: 1 }).tier).toBe('strong-warn');
    expect(buildPreflightVerdict({ ...base, heightFraction: 0.6, framesWithPose: 2 }).tier).toBe('strong-warn');
  });

  it('darkness and blur only warn, never strong-warn on their own', () => {
    expect(buildPreflightVerdict({ ...base, heightFraction: 0.6, meanLuminance: 0.02 }).tier).toBe('warn');
    expect(buildPreflightVerdict({ ...base, heightFraction: 0.6, blurVariance: 1 }).tier).toBe('warn');
  });
});
