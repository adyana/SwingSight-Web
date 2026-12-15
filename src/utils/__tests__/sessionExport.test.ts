import { describe, it, expect } from 'vitest';
import { sessionToJson, sessionsToCsv, sessionFileName } from '../sessionExport';
import type { PersistedSwingSession } from '../../types/swingAnalysis';

function makeSession(id: string, fileName = 'swing.mp4'): PersistedSwingSession {
  return {
    id,
    createdAt: Date.parse('2026-01-02T03:04:05.000Z'),
    source: 'upload',
    perspective: 'DTL',
    fileName,
    analysis: {
      id: `analysis-${id}`,
      createdAt: Date.parse('2026-01-02T03:04:05.000Z'),
      source: 'upload',
      perspective: 'DTL',
      durationSec: 3.2,
      trimStartSec: 0.5,
      trimEndSec: 3.7,
      poseFrames: [],
      phases: [{ id: 'P1', name: 'Address', timeSec: 0.6, confidence: 0.9 }],
      metrics: {
        spineAngleEstimate: 28.5, shoulderTiltEstimate: 3.1, centerShiftProxy: 2.4,
        headMovementProxy: null, backswingTimeSec: 1.1, downswingTimeSec: 0.37, tempoRatio: 2.97,
      },
      quality: { score: 82, poseDetectionRate: 91, averageLandmarkConfidence: 0.87, sampledFrames: 48, detectedFrames: 44, messages: [] },
    },
  };
}

describe('sessionExport', () => {
  it('sessionToJson round-trips the full session', () => {
    const session = makeSession('s1');
    const parsed = JSON.parse(sessionToJson(session)) as PersistedSwingSession;
    expect(parsed.id).toBe('s1');
    expect(parsed.analysis.metrics.spineAngleEstimate).toBe(28.5);
    expect(parsed.analysis.phases).toHaveLength(1);
  });

  it('sessionFileName is filesystem-safe and timestamped', () => {
    const name = sessionFileName(makeSession('s1'));
    expect(name).toMatch(/^swingsight-session-/);
    expect(name).not.toContain(':');
    expect(name.endsWith('.json')).toBe(true);
  });

  it('sessionsToCsv emits header + escaped rows with empty cells for null metrics', () => {
    const csv = sessionsToCsv([makeSession('s1', 'my, "swing".mp4'), makeSession('s2')]);
    const lines = csv.split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('tempoRatio');
    // Filename with comma/quote must be CSV-escaped.
    expect(lines[1]).toContain('"my, ""swing"".mp4"');
    expect(lines[1]).toContain('28.5');
    // headMovementProxy is null → empty field between centerShift and backswing.
    expect(lines[1]).toContain('2.4,,1.1');
  });

  it('sessionsToCsv with no sessions emits just the header', () => {
    const csv = sessionsToCsv([]);
    expect(csv.split('\n')).toHaveLength(1);
    expect(csv).toContain('id,createdAt,fileName');
  });
});
