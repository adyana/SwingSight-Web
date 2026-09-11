import { describe, it, expect } from 'vitest';
import { calculateShotFlight } from '../physics';
import { GOLF_CLUBS } from '../../data/golfClubs';

const defaultParams = {
  club: GOLF_CLUBS[0], // Driver
  clubheadSpeed: 114.0,
  attackAngle: 3.0,
  swingPath: 2.5,
  faceAngle: 1.0,
  windSpeedMph: 0,
  windDirectionDeg: 0,
  tempF: 72,
};

describe('calculateShotFlight', () => {
  it('returns a shot with positive distances', () => {
    const shot = calculateShotFlight(defaultParams);
    expect(shot.carryDistance).toBeGreaterThan(0);
    expect(shot.totalDistance).toBeGreaterThan(shot.carryDistance);
  });

  it('driver carry is realistic (~250-320yds for 114mph Pro)', () => {
    const shot = calculateShotFlight(defaultParams);
    // A 114mph / 167mph ball-speed driver with 9° launch flies 250-320 yards.
    // Regression guard: the prior air-density unit bug truncated flight to ~15yd.
    expect(shot.carryDistance).toBeGreaterThan(250);
    expect(shot.carryDistance).toBeLessThan(320);
    expect(shot.apexHeight).toBeGreaterThan(30);
    expect(shot.apexHeight).toBeLessThan(90);
    expect(shot.hangTime).toBeGreaterThan(4);
    expect(shot.hangTime).toBeLessThan(7);
  });

  it('ball speed is clubhead speed times smash factor', () => {
    const shot = calculateShotFlight(defaultParams);
    expect(shot.ballSpeed).toBeCloseTo(shot.clubheadSpeed * shot.smashFactor, 0);
  });

  it('total distance includes rollout', () => {
    const shot = calculateShotFlight(defaultParams);
    expect(shot.totalDistance).toBeGreaterThanOrEqual(shot.carryDistance);
  });

  it('higher clubhead speed produces more distance', () => {
    const slow = calculateShotFlight({ ...defaultParams, clubheadSpeed: 90 });
    const fast = calculateShotFlight({ ...defaultParams, clubheadSpeed: 120 });
    expect(fast.carryDistance).toBeGreaterThan(slow.carryDistance);
  });

  it('attack angle produces realistic driver carry in both directions', () => {
    // In the calibrated aero model, spin and launch trade off: a -2° AOA shot
    // spins ~3510rpm (stinger) while a +4° shot spins ~2350rpm. Carry is
    // dominated by ball speed, so both produce a realistic, tightly-banded
    // driver flight — not the old 15-yard pop-up from the density-unit bug.
    const down = calculateShotFlight({ ...defaultParams, attackAngle: -2 });
    const up = calculateShotFlight({ ...defaultParams, attackAngle: 4 });
    expect(up.carryDistance).toBeGreaterThan(250);
    expect(up.carryDistance).toBeLessThan(320);
    expect(down.carryDistance).toBeGreaterThan(250);
    expect(down.carryDistance).toBeLessThan(320);
    expect(Math.abs(up.carryDistance - down.carryDistance)).toBeLessThan(25);
    expect(Math.abs(up.spinRate - down.spinRate)).toBeGreaterThan(400);
  });

  it('extreme face-to-path produces a slice or hook', () => {
    const slice = calculateShotFlight({ ...defaultParams, faceAngle: 8, swingPath: -4 });
    expect(['Slice', 'Fade']).toContain(slice.curveType);
    const hook = calculateShotFlight({ ...defaultParams, faceAngle: -8, swingPath: 4 });
    expect(['Hook', 'Draw']).toContain(hook.curveType);
  });

  it('apex height is in reasonable range for driver', () => {
    const shot = calculateShotFlight(defaultParams);
    expect(shot.apexHeight).toBeGreaterThan(10);
    expect(shot.apexHeight).toBeLessThan(120);
  });

  it('hang time is positive', () => {
    expect(calculateShotFlight(defaultParams).hangTime).toBeGreaterThan(0);
  });

  it('trajectory points are non-empty', () => {
    const shot = calculateShotFlight(defaultParams);
    expect(shot.trajectoryPoints.length).toBeGreaterThan(0);
    expect(shot.trajectoryPoints[0].y).toBeGreaterThanOrEqual(0);
  });

  it('smash factor is between 1.10 and default', () => {
    const shot = calculateShotFlight(defaultParams);
    expect(shot.smashFactor).toBeGreaterThanOrEqual(1.10);
    expect(shot.smashFactor).toBeLessThanOrEqual(defaultParams.club.defaultSmashFactor);
  });

  it('spin rate is within realistic bounds', () => {
    const shot = calculateShotFlight(defaultParams);
    expect(shot.spinRate).toBeGreaterThanOrEqual(1200);
    expect(shot.spinRate).toBeLessThanOrEqual(13000);
  });

  it('uses biomechanics defaults when not provided', () => {
    const shot = calculateShotFlight(defaultParams);
    expect(shot.biomechanics).toBeDefined();
    expect(shot.biomechanics.addressSpine).toBe(28);
    expect(shot.biomechanics.tempoRatio).toBe(3.0);
  });

  it('hangTime is always positive even for extreme parameters', () => {
    // Test with very low clubhead speed and extreme attack angle
    const extremeShot = calculateShotFlight({
      ...defaultParams,
      clubheadSpeed: 40,
      attackAngle: -10,
      swingPath: 0,
      faceAngle: 0,
    });
    expect(extremeShot.hangTime).toBeGreaterThan(0);
    // Prevents division-by-zero in playback animation ticker
    expect(Number.isFinite(extremeShot.hangTime)).toBe(true);
  });

  it('trajectory ends near ground level (y ≈ 0)', () => {
    const shot = calculateShotFlight(defaultParams);
    const lastPoint = shot.trajectoryPoints[shot.trajectoryPoints.length - 1];
    // Ground roll points should have y = 0
    expect(lastPoint.y).toBe(0);
  });

  it('lateral deviation reflects face-to-path curvature', () => {
    const straight = calculateShotFlight({ ...defaultParams, faceAngle: 0, swingPath: 0 });
    const draw = calculateShotFlight({ ...defaultParams, faceAngle: -2, swingPath: 3 });
    const fade = calculateShotFlight({ ...defaultParams, faceAngle: 2, swingPath: -3 });
    // Draw should have positive lateral deviation (right for right-handed)
    // Fade should have negative lateral deviation (left for right-handed)
    // Both should deviate more than straight
    expect(Math.abs(draw.lateralDeviation)).toBeGreaterThan(Math.abs(straight.lateralDeviation));
    expect(Math.abs(fade.lateralDeviation)).toBeGreaterThan(Math.abs(straight.lateralDeviation));
  });
});
