/**
 * Display units for distances. Internal shot data stays in yards/feet
 * (physics engine convention); every UI surface converts at render time
 * via these helpers + the DistanceUnitContext provided by App.
 */
import { createContext, useContext } from 'react';

export type DistanceUnit = 'yd' | 'm';

export const DistanceUnitContext = createContext<DistanceUnit>('yd');
export const useDistanceUnit = (): DistanceUnit => useContext(DistanceUnitContext);

export const YD_TO_M = 0.9144;
export const FT_TO_M = 0.3048;

export const distUnitLabel = (unit: DistanceUnit): string => (unit === 'm' ? 'm' : 'yds');
export const heightUnitLabel = (unit: DistanceUnit): string => (unit === 'm' ? 'm' : 'ft');

/** Convert a yard value to the display unit (numeric, rounded to `digits`). */
export function distValue(yards: number, unit: DistanceUnit, digits = 1): number {
  const v = unit === 'm' ? yards * YD_TO_M : yards;
  return Number(v.toFixed(digits));
}

/** Convert a feet value to the display unit (numeric, rounded to `digits`). */
export function heightValue(feet: number, unit: DistanceUnit, digits = 1): number {
  const v = unit === 'm' ? feet * FT_TO_M : feet;
  return Number(v.toFixed(digits));
}

/** Format a yard distance for display, e.g. "253.3 yds" or "231.6 m". */
export function fmtDist(yards: number, unit: DistanceUnit, digits = 1): string {
  return `${distValue(yards, unit, digits)} ${distUnitLabel(unit)}`;
}

/** Format a feet height for display, e.g. "102.3 ft" or "31.2 m". */
export function fmtHeightFt(feet: number, unit: DistanceUnit, digits = 1): string {
  return `${heightValue(feet, unit, digits)} ${heightUnitLabel(unit)}`;
}

/** Signed delta formatting for comparisons: "+18.4 yds" / "-3.2 m". */
export function fmtDistDelta(yards: number, unit: DistanceUnit, digits = 1): string {
  const v = distValue(yards, unit, digits);
  return `${v > 0 ? '+' : ''}${v} ${distUnitLabel(unit)}`;
}

/** User-entered value (in the display unit) back to internal yards. */
export function unitToYards(value: number, unit: DistanceUnit): number {
  return unit === 'm' ? value / YD_TO_M : value;
}

/* --- Speeds & temperature: metric mode converts mph→km/h and °F→°C --- */

export const MPH_TO_KMH = 1.609344;

export const speedLabel = (unit: DistanceUnit): string => (unit === 'm' ? 'km/h' : 'mph');
export const tempLabel = (unit: DistanceUnit): string => (unit === 'm' ? '°C' : '°F');

/** Convert an internal mph value to the display unit (numeric). */
export function speedValue(mph: number, unit: DistanceUnit, digits = 1): number {
  const v = unit === 'm' ? mph * MPH_TO_KMH : mph;
  return Number(v.toFixed(digits));
}

/** Format a speed for display, e.g. "167.2 mph" or "269.1 km/h". */
export function fmtSpeed(mph: number, unit: DistanceUnit, digits = 1): string {
  return `${speedValue(mph, unit, digits)} ${speedLabel(unit)}`;
}

/** Signed speed delta: "+8.4 mph" / "-12.9 km/h". */
export function fmtSpeedDelta(mph: number, unit: DistanceUnit, digits = 1): string {
  const v = speedValue(mph, unit, digits);
  return `${v > 0 ? '+' : ''}${v} ${speedLabel(unit)}`;
}

/** User-entered display speed back to internal mph. */
export function displayToMph(value: number, unit: DistanceUnit): number {
  return unit === 'm' ? value / MPH_TO_KMH : value;
}

/** Convert an internal °F value to the display unit (numeric). */
export function tempValue(fahrenheit: number, unit: DistanceUnit, digits = 1): number {
  const v = unit === 'm' ? ((fahrenheit - 32) * 5) / 9 : fahrenheit;
  return Number(v.toFixed(digits));
}

/** Format a temperature for display, e.g. "72°F" or "22°C". */
export function fmtTemp(fahrenheit: number, unit: DistanceUnit, digits = 0): string {
  return `${tempValue(fahrenheit, unit, digits)}${tempLabel(unit)}`;
}

/** User-entered display temperature back to internal °F. */
export function displayToFahrenheit(value: number, unit: DistanceUnit): number {
  return unit === 'm' ? (value * 9) / 5 + 32 : value;
}
