import { describe, it, expect } from 'vitest';
import { pickBallDetection } from '../ballDetection';

const det = (categoryName: string, score: number, cx: number, cy: number, w = 20, h = 20) => ({
  categoryName,
  score,
  originX: cx * 1000 - w / 2,
  originY: cy * 1000 - h / 2,
  width: w,
  height: h,
});

describe('pickBallDetection', () => {
  const feet = { x: 0.3, y: 0.75 };

  it('picks the ball near the feet', () => {
    const picked = pickBallDetection([det('sports ball', 0.82, 0.36, 0.7)], 1000, 1000, feet);
    expect(picked).not.toBeNull();
    expect(picked!.x).toBeCloseTo(0.36, 5);
    expect(picked!.confidence).toBe(0.82);
  });

  it('rejects balls in the sky, huge boxes and far-away detections', () => {
    expect(pickBallDetection([det('sports ball', 0.9, 0.35, 0.1)], 1000, 1000, feet)).toBeNull();
    expect(pickBallDetection([det('sports ball', 0.9, 0.32, 0.72, 400, 400)], 1000, 1000, feet)).toBeNull();
    expect(pickBallDetection([det('sports ball', 0.9, 0.85, 0.8)], 1000, 1000, feet)).toBeNull();
  });

  it('prefers the closer ball over a marginally higher-scored far one', () => {
    const picked = pickBallDetection(
      [det('sports ball', 0.8, 0.55, 0.8), det('sports ball', 0.7, 0.33, 0.72)],
      1000,
      1000,
      feet,
    );
    expect(picked!.x).toBeCloseTo(0.33, 5);
  });

  it('ignores non-ball categories', () => {
    expect(pickBallDetection([det('person', 0.99, 0.31, 0.7)], 1000, 1000, feet)).toBeNull();
  });
});
