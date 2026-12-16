/**
 * Progress trends from persisted sessions (L3) + storage formatting.
 * Pure helpers: group sessions by club (newer sessions carry
 * clubShortName; legacy/imported ones group as "Unknown") and summarise
 * tempo/quality movement over time.
 */
import type { PersistedSwingSession } from '../types/swingAnalysis';

export interface ClubTrend {
  club: string;
  sessionCount: number;
  /** Chronological (oldest first) quality scores. */
  qualityValues: number[];
  /** Chronological tempo values; null where tempo was gated/missing. */
  tempoValues: Array<number | null>;
  latestQuality: number | null;
  latestTempo: number | null;
  /** Last reported tempo minus first reported tempo, or null. */
  tempoDelta: number | null;
}

export function computeClubTrends(sessions: PersistedSwingSession[]): ClubTrend[] {
  const byClub = new Map<string, PersistedSwingSession[]>();
  for (const session of sessions) {
    const club = session.clubShortName || 'Unknown';
    const list = byClub.get(club) ?? [];
    list.push(session);
    byClub.set(club, list);
  }
  const trends: ClubTrend[] = [];
  for (const [club, list] of byClub.entries()) {
    const chronological = [...list].sort((x, y) => x.createdAt - y.createdAt);
    const tempoValues = chronological.map((s) => s.analysis.metrics.tempoRatio);
    const reported = tempoValues.filter((v): v is number => v != null);
    trends.push({
      club,
      sessionCount: chronological.length,
      qualityValues: chronological.map((s) => s.analysis.quality.score),
      tempoValues,
      latestQuality: chronological[chronological.length - 1]?.analysis.quality.score ?? null,
      latestTempo: reported.length ? reported[reported.length - 1] : null,
      tempoDelta: reported.length >= 2 ? Number((reported[reported.length - 1] - reported[0]).toFixed(2)) : null,
    });
  }
  return trends.sort((a, b) => b.sessionCount - a.sessionCount || a.club.localeCompare(b.club));
}

/** Human-readable byte size (binary units), e.g. "1.2 MB". */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = units[0];
  for (const next of units.slice(1)) {
    if (value < 1024) break;
    value /= 1024;
    unit = next;
  }
  return `${value >= 100 ? Math.round(value) : value.toFixed(1)} ${unit}`;
}
