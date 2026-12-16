/**
 * Local-only activation funnel counters (L2, decision: local counters,
 * no network events). Counts live in localStorage on this device only —
 * the same event-name taxonomy is intended to mirror on Android (A7)
 * so cross-platform activation can be compared later without accounts.
 */
export const FUNNEL_EVENTS = [
  'sample_started',
  'upload_started',
  'analysis_completed',
  'analysis_gated',
  'preflight_warned',
] as const;

export type FunnelEventName = (typeof FUNNEL_EVENTS)[number];
export type FunnelCounts = Record<FunnelEventName, number>;

const STORAGE_KEY = 'swingsight.funnel.v1';

const emptyCounts = (): FunnelCounts =>
  Object.fromEntries(FUNNEL_EVENTS.map((name) => [name, 0])) as FunnelCounts;

export function readFunnelCounts(storage: Pick<Storage, 'getItem'> = localStorage): FunnelCounts {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return emptyCounts();
    const parsed = JSON.parse(raw) as Partial<FunnelCounts>;
    const counts = emptyCounts();
    for (const name of FUNNEL_EVENTS) {
      const value = parsed[name];
      counts[name] = typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
    }
    return counts;
  } catch {
    return emptyCounts();
  }
}

export function recordFunnelEvent(
  name: FunnelEventName,
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): FunnelCounts {
  const counts = readFunnelCounts(storage);
  counts[name] += 1;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(counts));
  } catch {
    // Private-mode/quota failures must never break analysis.
  }
  return counts;
}
