/**
 * Export helpers for persisted swing sessions.
 *
 * SwingSight-Web is local-only (no accounts/sync yet), so export is the way
 * data leaves the browser: per-session JSON (full analysis incl. pose
 * frames) and an all-sessions metrics CSV for spreadsheet analysis.
 * Accounts/sync can later sit behind the same PersistedSwingSession shape.
 */
import type { PersistedSwingSession } from '../types/swingAnalysis';

export function sessionFileName(session: PersistedSwingSession): string {
  const stamp = new Date(session.createdAt).toISOString().replace(/[:.]/g, '-');
  return `swingsight-session-${stamp}.json`;
}

/** Full session as pretty-printed JSON (video blob is stored separately and not included). */
export function sessionToJson(session: PersistedSwingSession): string {
  return JSON.stringify(session, null, 2);
}

function csvCell(value: string | number | null | undefined): string {
  if (value == null) return '';
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const CSV_HEADERS = [
  'id', 'createdAt', 'fileName', 'source', 'perspective',
  'qualityScore', 'poseDetectionRate', 'avgLandmarkConfidence',
  'tempoRatio', 'spineAngleEstimate', 'shoulderTiltEstimate',
  'centerShiftProxy', 'headMovementProxy', 'backswingTimeSec', 'downswingTimeSec',
  'phaseCount', 'durationSec',
] as const;

/** All sessions as a metrics CSV (one row per session, newest first as given). */
export function sessionsToCsv(sessions: PersistedSwingSession[]): string {
  const rows = sessions.map((s) => {
    const m = s.analysis.metrics;
    const q = s.analysis.quality;
    return [
      s.id,
      new Date(s.createdAt).toISOString(),
      s.fileName,
      s.source,
      s.perspective,
      q.score,
      q.poseDetectionRate,
      q.averageLandmarkConfidence,
      m.tempoRatio ?? '',
      m.spineAngleEstimate ?? '',
      m.shoulderTiltEstimate ?? '',
      m.centerShiftProxy ?? '',
      m.headMovementProxy ?? '',
      m.backswingTimeSec ?? '',
      m.downswingTimeSec ?? '',
      s.analysis.phases.length,
      s.analysis.durationSec,
    ].map(csvCell).join(',');
  });
  return [CSV_HEADERS.join(','), ...rows].join('\n');
}

export function downloadTextFile(fileName: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
