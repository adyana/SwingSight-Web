import { describe, it, expect } from 'vitest';
import {
  fmtDist,
  fmtHeightFt,
  fmtDistDelta,
  fmtSpeed,
  fmtSpeedDelta,
  fmtTemp,
  distValue,
  heightValue,
  speedValue,
  tempValue,
  unitToYards,
  displayToMph,
  displayToFahrenheit,
} from '../units';

describe('distance unit formatting', () => {
  it('yards mode passes values through', () => {
    expect(fmtDist(253.3, 'yd')).toBe('253.3 yds');
    expect(fmtHeightFt(102.3, 'yd')).toBe('102.3 ft');
    expect(distValue(100, 'yd', 0)).toBe(100);
  });

  it('meters mode converts with 0.9144 / 0.3048', () => {
    expect(fmtDist(253.3, 'm')).toBe('231.6 m');
    expect(fmtHeightFt(102.3, 'm')).toBe('31.2 m');
    expect(distValue(100, 'm', 0)).toBe(91);
    expect(heightValue(100, 'm', 0)).toBe(30);
  });

  it('deltas are signed in both modes', () => {
    expect(fmtDistDelta(18.4, 'yd')).toBe('+18.4 yds');
    expect(fmtDistDelta(-3.2, 'yd')).toBe('-3.2 yds');
    expect(fmtDistDelta(18.4, 'm')).toBe('+16.8 m');
    expect(fmtDistDelta(0, 'm')).toBe('0 m');
  });

  it('round-trips user input back to yards', () => {
    expect(unitToYards(91.44, 'm')).toBeCloseTo(100, 5);
    expect(unitToYards(175, 'yd')).toBe(175);
  });

  it('speeds convert mph ⇄ km/h', () => {
    expect(fmtSpeed(114, 'yd', 0)).toBe('114 mph');
    expect(fmtSpeed(114, 'm', 0)).toBe('183 km/h');
    expect(fmtSpeed(167.2, 'm')).toBe('269.1 km/h');
    expect(speedValue(60, 'm', 0)).toBe(97);
    expect(fmtSpeedDelta(8.4, 'm')).toBe('+13.5 km/h');
    expect(fmtSpeedDelta(-8.4, 'yd')).toBe('-8.4 mph');
    expect(displayToMph(160.9344, 'm')).toBeCloseTo(100, 5);
    expect(displayToMph(114, 'yd')).toBe(114);
  });

  it('temperatures convert °F ⇄ °C', () => {
    expect(fmtTemp(72, 'yd')).toBe('72°F');
    expect(fmtTemp(72, 'm')).toBe('22°C');
    expect(fmtTemp(32, 'm')).toBe('0°C');
    expect(fmtTemp(212, 'm')).toBe('100°C');
    expect(tempValue(59, 'm', 0)).toBe(15);
    expect(displayToFahrenheit(22, 'm')).toBeCloseTo(71.6, 5);
    expect(displayToFahrenheit(72, 'yd')).toBe(72);
  });
});
