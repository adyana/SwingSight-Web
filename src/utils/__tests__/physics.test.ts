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
    // A 114mph / 167mph ball-speed driver with ~11° launch flies 250-320 yards.
    // Regression guard: the prior air-density unit bug truncated flight to ~15yd.
    // Apex reference for an optimized driver is ~90-110ft (the old <90ft bound
    // predated the launch-monitor calibration).
    expect(shot.carryDistance).toBeGreaterThan(250);
    expect(shot.carryDistance).toBeLessThan(320);
    expect(shot.apexHeight).toBeGreaterThan(75);
    expect(shot.apexHeight).toBeLessThan(115);
    expect(shot.hangTime).toBeGreaterThan(5.5);
    expect(shot.hangTime).toBeLessThan(7.5);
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
    // Downward strike on driver costs a little carry (higher spin, lower
    // launch): ~245-249yd at this speed in the calibrated model.
    expect(down.carryDistance).toBeGreaterThan(240);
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
    // Draw curves left (negative lateral), fade curves right (positive);
    // both should deviate more than the straight reference shot.
    expect(draw.lateralDeviation).toBeLessThan(straight.lateralDeviation);
    expect(fade.lateralDeviation).toBeGreaterThan(straight.lateralDeviation);
    expect(Math.abs(draw.lateralDeviation)).toBeGreaterThan(Math.abs(straight.lateralDeviation));
    expect(Math.abs(fade.lateralDeviation)).toBeGreaterThan(Math.abs(straight.lateralDeviation));
  });
});

/* ================================================================== */
/*  Launch-monitor reference calibration (golden ranges)               */
/*  Sea level, 59°F, no wind, square face/path, club at its reference  */
/*  speed + attack angle. Ranges are launch-monitor reference         */
/*  averages with tolerance (carry ±~12yd, launch ±~1.5-2°, spin       */
/*  ±~10%). If calibration parameters change, update these ranges      */
/*  deliberately — they are the per-club contract.                      */
/* ================================================================== */

interface ReferenceRange {
  shortName: string;
  launch: [number, number];
  backspin: [number, number];
  carry: [number, number];
  apex: [number, number];
  hang: [number, number];
}

const REFERENCE_RANGES: ReferenceRange[] = [
  { shortName: '1W', launch: [9, 12.5], backspin: [2100, 2850], carry: [229, 253], apex: [73, 105], hang: [5.6, 6.8] },
  { shortName: '3W', launch: [10.8, 14], backspin: [3000, 3850], carry: [221, 245], apex: [82, 115], hang: [5.9, 7.1] },
  { shortName: '5W', launch: [11.9, 15], backspin: [3750, 4700], carry: [209, 233], apex: [82, 118], hang: [5.9, 7.2] },
  { shortName: '4I', launch: [12.8, 15.8], backspin: [4300, 5350], carry: [189, 213], apex: [76, 110], hang: [5.7, 6.9] },
  { shortName: '5I', launch: [13.8, 16.8], backspin: [4850, 6000], carry: [180, 204], apex: [75, 108], hang: [5.7, 6.9] },
  { shortName: '6I', launch: [14.8, 17.8], backspin: [5550, 6850], carry: [170, 194], apex: [74, 107], hang: [5.6, 6.8] },
  { shortName: '7I', launch: [16.3, 19.3], backspin: [6300, 7700], carry: [159, 183], apex: [73, 106], hang: [5.5, 6.7] },
  { shortName: '8I', launch: [17.6, 20.6], backspin: [7100, 8650], carry: [144, 168], apex: [68, 102], hang: [5.3, 6.5] },
  { shortName: '9I', launch: [19.1, 22.1], backspin: [8000, 9600], carry: [129, 153], apex: [63, 98], hang: [5.0, 6.2] },
  { shortName: 'PW', launch: [20, 24], backspin: [8650, 10350], carry: [114, 138], apex: [56, 92], hang: [4.7, 5.9] },
  { shortName: 'GW', launch: [22, 26], backspin: [9050, 10750], carry: [100, 124], apex: [51, 86], hang: [4.4, 5.5] },
  { shortName: 'SW', launch: [24.4, 28.4], backspin: [9500, 11350], carry: [84, 108], apex: [44, 78], hang: [4.0, 5.2] },
  { shortName: 'LW', launch: [26, 30], backspin: [9900, 11700], carry: [69, 93], apex: [36, 70], hang: [3.6, 4.7] },
];

describe('launch-monitor reference calibration', () => {
  it.each(REFERENCE_RANGES)('$shortName reference delivery falls in launch-monitor ranges', (ref) => {
    const club = GOLF_CLUBS.find((c) => c.shortName === ref.shortName);
    expect(club, `club ${ref.shortName} exists`).toBeDefined();
    const shot = calculateShotFlight({
      club: club!,
      clubheadSpeed: club!.defaultSpeed,
      attackAngle: club!.defaultAttackAngle,
      swingPath: 0,
      faceAngle: 0,
      windSpeedMph: 0,
      windDirectionDeg: 0,
      tempF: 59,
    });
    expect(shot.launchAngle).toBeGreaterThanOrEqual(ref.launch[0]);
    expect(shot.launchAngle).toBeLessThanOrEqual(ref.launch[1]);
    expect(shot.backspin).toBeGreaterThanOrEqual(ref.backspin[0]);
    expect(shot.backspin).toBeLessThanOrEqual(ref.backspin[1]);
    expect(shot.carryDistance).toBeGreaterThanOrEqual(ref.carry[0]);
    expect(shot.carryDistance).toBeLessThanOrEqual(ref.carry[1]);
    expect(shot.apexHeight).toBeGreaterThanOrEqual(ref.apex[0]);
    expect(shot.apexHeight).toBeLessThanOrEqual(ref.apex[1]);
    expect(shot.hangTime).toBeGreaterThanOrEqual(ref.hang[0]);
    expect(shot.hangTime).toBeLessThanOrEqual(ref.hang[1]);
    // Carry must decrease monotonically down the bag at reference speeds.
  });

  it('carry decreases monotonically from driver to lob wedge at reference speeds', () => {
    const carries = GOLF_CLUBS.map(
      (club) =>
        calculateShotFlight({
          club,
          clubheadSpeed: club.defaultSpeed,
          attackAngle: club.defaultAttackAngle,
          swingPath: 0,
          faceAngle: 0,
          windSpeedMph: 0,
          windDirectionDeg: 0,
          tempF: 59,
        }).carryDistance,
    );
    for (let i = 1; i < carries.length; i += 1) {
      expect(carries[i]).toBeLessThan(carries[i - 1]);
    }
  });
});

describe('wind and temperature effects', () => {
  const driverRef = {
    club: GOLF_CLUBS[0],
    clubheadSpeed: GOLF_CLUBS[0].defaultSpeed,
    attackAngle: GOLF_CLUBS[0].defaultAttackAngle,
    swingPath: 0,
    faceAngle: 0,
    tempF: 59,
  };

  it('headwind shortens carry and tailwind extends it', () => {
    const calm = calculateShotFlight({ ...driverRef, windSpeedMph: 0, windDirectionDeg: 0 });
    const head = calculateShotFlight({ ...driverRef, windSpeedMph: 10, windDirectionDeg: 0 });
    const tail = calculateShotFlight({ ...driverRef, windSpeedMph: 10, windDirectionDeg: 180 });
    expect(head.carryDistance).toBeLessThan(calm.carryDistance - 8);
    expect(tail.carryDistance).toBeGreaterThan(calm.carryDistance + 5);
  });

  it('crosswind from the right pushes the ball left (and vice versa)', () => {
    const fromRight = calculateShotFlight({ ...driverRef, windSpeedMph: 10, windDirectionDeg: 90 });
    const fromLeft = calculateShotFlight({ ...driverRef, windSpeedMph: 10, windDirectionDeg: 270 });
    expect(fromRight.lateralDeviation).toBeLessThan(-5);
    expect(fromLeft.lateralDeviation).toBeGreaterThan(5);
  });

  it('hotter air (lower density) carries further than colder air', () => {
    const hot = calculateShotFlight({ ...driverRef, windSpeedMph: 0, tempF: 90 });
    const cold = calculateShotFlight({ ...driverRef, windSpeedMph: 0, tempF: 40 });
    expect(hot.carryDistance).toBeGreaterThan(cold.carryDistance + 3);
  });

  it('zero wind at 59°F reproduces the reference case regardless of direction field', () => {
    const a = calculateShotFlight({ ...driverRef, windSpeedMph: 0, windDirectionDeg: 0 });
    const b = calculateShotFlight({ ...driverRef, windSpeedMph: 0, windDirectionDeg: 123 });
    expect(b.carryDistance).toBeCloseTo(a.carryDistance, 1);
    expect(b.lateralDeviation).toBeCloseTo(a.lateralDeviation, 1);
  });
});
