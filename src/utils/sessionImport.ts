/**
 * Cross-device session import (L3): validate an exported session JSON
 * file and normalise it for storage. The video blob is not part of the
 * export, so imported sessions restore analysis data only (existing
 * legacy-session behaviour). A fresh id is assigned to avoid collisions.
 */
import type { PersistedSwingSession } from '../types/swingAnalysis';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Parse + validate exported JSON text. Throws a user-readable Error on
 * any shape problem; a thrown parse never reaches storage.
 */
export function parseImportedSession(text: string): PersistedSwingSession {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  if (!isRecord(parsed)) throw new Error('That file is not a SwingSight session export.');
  const analysis = parsed.analysis;
  if (!isRecord(analysis)) throw new Error('Session is missing its analysis data.');
  if (!Array.isArray(analysis.poseFrames)) throw new Error('Session is missing pose frames.');
  if (!Array.isArray(analysis.phases)) throw new Error('Session is missing detected phases.');
  if (!isRecord(analysis.metrics) || !isRecord(analysis.quality)) {
    throw new Error('Session is missing metrics or quality data.');
  }
  const source = parsed.source === 'recording' ? 'recording' : 'upload';
  const perspective = parsed.perspective === 'FaceOn' ? 'FaceOn' : 'DTL';
  const createdAt =
    typeof parsed.createdAt === 'number' && Number.isFinite(parsed.createdAt)
      ? parsed.createdAt
      : Date.now();
  const session: PersistedSwingSession = {
    id: crypto.randomUUID(),
    createdAt,
    source,
    perspective,
    fileName: typeof parsed.fileName === 'string' && parsed.fileName ? parsed.fileName : 'Imported session',
    analysis: analysis as unknown as PersistedSwingSession['analysis'],
    ...(typeof parsed.clubShortName === 'string' && parsed.clubShortName
      ? { clubShortName: parsed.clubShortName }
      : {}),
  };
  return session;
}
