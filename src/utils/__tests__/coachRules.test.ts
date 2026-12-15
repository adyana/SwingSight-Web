import { describe, it, expect } from 'vitest';
import { buildLocalAnalysis, buildCaddyRecommendation } from '../coachRules';
import { calculateShotFlight } from '../physics';
import { GOLF_CLUBS } from '../../data/golfClubs';
import type { SwingAnalysisResult } from '../../types/swingAnalysis';

function driverShot() {
  return calculateShotFlight({
    club: GOLF_CLUBS[0],
    clubheadSpeed: 108,
    attackAngle: 2.5,
    swingPath: -3,
    faceAngle: 1,
    windSpeedMph: 0,
    tempF: 59,
  });
}

function makePose(metrics: Partial<SwingAnalysisResult['metrics']>, qualityScore = 85): SwingAnalysisResult {
  return {
    id: 'pose-1',
    createdAt: Date.now(),
    source: 'upload',
    perspective: 'DTL',
    durationSec: 3,
    trimStartSec: 0,
    trimEndSec: 3,
    poseFrames: [],
    phases: [
      { id: 'P1', name: 'Address', timeSec: 0.2, confidence: 0.9 },
      { id: 'P4', name: 'Top', timeSec: 1.4, confidence: 0.9 },
      { id: 'P7', name: 'Impact', timeSec: 1.8, confidence: 0.9 },
    ],
    metrics: {
      spineAngleEstimate: 30,
      shoulderTiltEstimate: 4,
      centerShiftProxy: 2,
      headMovementProxy: 3,
      backswingTimeSec: 1.2,
      downswingTimeSec: 0.4,
      tempoRatio: 3.0,
      ...metrics,
    },
    quality: { score: qualityScore, poseDetectionRate: 90, averageLandmarkConfidence: 0.85, sampledFrames: 45, detectedFrames: 40, messages: [] },
  };
}

describe('buildLocalAnalysis', () => {
  it('produces structured analysis without pose data', () => {
    const result = buildLocalAnalysis(driverShot(), null);
    expect(typeof result.summary).toBe('string');
    expect(result.strengths.length).toBeGreaterThanOrEqual(2);
    expect(result.leaks.length).toBeGreaterThanOrEqual(1);
    expect(result.drills).toHaveLength(2);
    expect(typeof result.pgaTourComparison).toBe('string');
  });

  it('flags out-to-in path as a leak', () => {
    const result = buildLocalAnalysis(driverShot(), null);
    expect(result.leaks.join(' ')).toMatch(/Out-to-in/);
  });

  it('pose-enhanced: high center shift adds sway leak and stability drill', () => {
    const result = buildLocalAnalysis(driverShot(), makePose({ centerShiftProxy: 9 }));
    expect(result.leaks.join(' ')).toMatch(/center-of-mass shift/);
    expect(result.drills.map((d) => d.name)).toContain('Tee-Line Stability Drill');
  });

  it('pose-enhanced: fast tempo is called out against the 3:1 benchmark', () => {
    const result = buildLocalAnalysis(driverShot(), makePose({ tempoRatio: 2.0 }));
    expect(result.biomechanicsFeedback).toMatch(/2\.0:1/);
    expect(result.biomechanicsFeedback).toMatch(/slightly fast/);
  });

  it('pose-enhanced: low quality scores carry a caution note', () => {
    const result = buildLocalAnalysis(driverShot(), makePose({}, 35));
    expect(result.biomechanicsFeedback).toMatch(/confidence moderate \(35%\)/);
  });

  it('is deterministic: same inputs produce identical output', () => {
    const shot = driverShot();
    const pose = makePose({});
    expect(buildLocalAnalysis(shot, pose)).toEqual(buildLocalAnalysis(shot, pose));
  });
});

describe('buildCaddyRecommendation', () => {
  it('headwind + uphill plays longer than the flag', () => {
    const rec = buildCaddyRecommendation({
      targetDistanceYards: 175, windSpeedMph: 12, windDirection: 'Headwind & Left-to-Right', elevationFeet: 15,
    });
    // +12*1.2 = 14.4 wind, +5 elevation → ~194
    expect(rec.playsLikeDistance).toBeGreaterThan(185);
    expect(rec.recommendedClub).toBe('5-Iron');
  });

  it('tailwind plays shorter than the flag', () => {
    const rec = buildCaddyRecommendation({
      targetDistanceYards: 175, windSpeedMph: 12, windDirection: 'Direct Tailwind', elevationFeet: 0,
    });
    expect(rec.playsLikeDistance).toBeLessThan(170);
  });

  it('crosswind has only a minor distance effect', () => {
    const rec = buildCaddyRecommendation({
      targetDistanceYards: 175, windSpeedMph: 12, windDirection: 'Crosswind Left-to-Right', elevationFeet: 0,
    });
    expect(Math.abs(rec.playsLikeDistance - 175)).toBeLessThan(6);
  });

  it('calm flat conditions play as the flag', () => {
    const rec = buildCaddyRecommendation({
      targetDistanceYards: 150, windSpeedMph: 0, windDirection: 'Direct Headwind', elevationFeet: 0,
    });
    expect(rec.playsLikeDistance).toBe(150);
    expect(rec.recommendedClub).toBe('7-Iron');
  });
});
