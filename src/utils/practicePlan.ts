/**
 * 7-day practice plan derived from coach drills (L3). Pure rotation +
 * localStorage persistence of done-state. No network, no account.
 */
export interface PlanDrill {
  name: string;
  focus?: string;
  instructions?: string;
}

export interface PlanDay {
  /** ISO date (yyyy-mm-dd, local). */
  date: string;
  drill: PlanDrill;
}

const STORAGE_KEY = 'swingsight.practice-plan.v1';

const DAY_MS = 24 * 60 * 60 * 1000;

export function isoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Rotate drills across `days` consecutive days starting at `startISODate`. */
export function buildPracticePlan(drills: PlanDrill[], startISODate: string, days = 7): PlanDay[] {
  if (!drills.length || days <= 0) return [];
  const start = new Date(`${startISODate}T12:00:00`);
  if (Number.isNaN(start.getTime())) return [];
  return Array.from({ length: days }, (_, i) => ({
    date: isoDate(new Date(start.getTime() + i * DAY_MS)),
    drill: drills[i % drills.length],
  }));
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

function readDoneSet(storage: StorageLike): Set<string> {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as { done?: unknown }) : null;
    return new Set(Array.isArray(parsed?.done) ? parsed.done.filter((v): v is string => typeof v === 'string') : []);
  } catch {
    return new Set();
  }
}

export function loadDoneDays(storage: StorageLike = localStorage): Set<string> {
  return readDoneSet(storage);
}

export function setDayDone(date: string, done: boolean, storage: StorageLike = localStorage): Set<string> {
  const set = readDoneSet(storage);
  if (done) set.add(date); else set.delete(date);
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify({ done: [...set], lastReviewed: date }));
  } catch {
    // Private mode/quota: plan checkboxes simply will not persist.
  }
  return set;
}
