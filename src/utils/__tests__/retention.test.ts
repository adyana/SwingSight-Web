import { describe, it, expect } from 'vitest';
import type { PersistedSwingSession, SwingAnalysisResult } from '../../types/swingAnalysis';
import { progressAt, timeAtProgress, metricDeltas, orderBeforeAfter } from '../beforeAfter';
import { computeClubTrends, formatBytes } from '../progress';
import { buildPracticePlan, loadDoneDays, setDayDone, isoDate } from '../practicePlan';
import { shareCardLines, buildReportHtml, escapeHtml } from '../shareReport';
import { parseImportedSession } from '../sessionImport';

function makeAnalysis(overrides: Partial<SwingAnalysisResult> = {}): SwingAnalysisResult {
  return {
    id: 'a1',
    createdAt: 1000,
    source: 'upload',
    perspective: 'DTL',
    durationSec: 10,
    trimStartSec: 0,
    trimEndSec: 10,
    poseFrames: [],
    phases: [
      { id: 'P1', name: 'Address', timeSec: 2, confidence: 0.9 },
      { id: 'P8', name: 'Finish', timeSec: 8, confidence: 0.9 },
    ],
    metrics: {
      spineAngleEstimate: 30, shoulderTiltEstimate: 5, centerShiftProxy: 2,
      headMovementProxy: 3, backswingTimeSec: 1.5, downswingTimeSec: 0.5, tempoRatio: 3,
    },
    quality: { score: 90, poseDetectionRate: 100, averageLandmarkConfidence: 90, sampledFrames: 10, detectedFrames: 10, messages: [] },
    ...overrides,
  };
}

function makeSession(overrides: Partial<PersistedSwingSession> = {}): PersistedSwingSession {
  return {
    id: 's1',
    createdAt: 1000,
    source: 'upload',
    perspective: 'DTL',
    fileName: 'swing.mp4',
    analysis: makeAnalysis(),
    ...overrides,
  };
}

describe('beforeAfter alignment', () => {
  const a = makeAnalysis();

  it('maps P1->0 and P8->1, clamping outside', () => {
    expect(progressAt(a, 2)).toBe(0);
    expect(progressAt(a, 8)).toBe(1);
    expect(progressAt(a, 0)).toBe(0);
    expect(progressAt(a, 99)).toBe(1);
    expect(progressAt(a, 5)).toBeCloseTo(0.5, 10);
  });

  it('round-trips progress <-> time', () => {
    expect(timeAtProgress(a, 0)).toBe(2);
    expect(timeAtProgress(a, 1)).toBe(8);
    expect(timeAtProgress(a, progressAt(a, 3.5))).toBeCloseTo(3.5, 10);
  });

  it('falls back to trim bounds without phases', () => {
    const bare = makeAnalysis({ phases: [] });
    expect(progressAt(bare, 5)).toBeCloseTo(0.5, 10);
  });

  it('orders chronologically and computes deltas with nulls', () => {
    const before = makeSession({ id: 'b', createdAt: 1 });
    const after = makeSession({
      id: 'a', createdAt: 2,
      analysis: makeAnalysis({
        metrics: { spineAngleEstimate: null, shoulderTiltEstimate: 9, centerShiftProxy: 1, headMovementProxy: 3, backswingTimeSec: 1.2, downswingTimeSec: 0.4, tempoRatio: 2.5 },
        quality: { score: 95, poseDetectionRate: 100, averageLandmarkConfidence: 90, sampledFrames: 10, detectedFrames: 10, messages: [] },
      }),
    });
    expect(orderBeforeAfter(after, before).map((s) => s.id)).toEqual(['b', 'a']);
    const rows = metricDeltas(before, after);
    const tempo = rows.find((r) => r.label === 'Tempo');
    expect(tempo).toMatchObject({ a: 3, b: 2.5, delta: -0.5 });
    const spine = rows.find((r) => r.label.startsWith('Spine'));
    expect(spine?.delta).toBeNull();
  });
});

describe('computeClubTrends + formatBytes', () => {
  it('groups by club, keeps missing tempo as null slots, deltas reported values', () => {
    const s1 = makeSession({ id: '1', createdAt: 1, clubShortName: '7I' });
    const s2 = makeSession({
      id: '2', createdAt: 2, clubShortName: '7I',
      analysis: makeAnalysis({ metrics: { spineAngleEstimate: 30, shoulderTiltEstimate: 5, centerShiftProxy: 2, headMovementProxy: 3, backswingTimeSec: 1.5, downswingTimeSec: 0.5, tempoRatio: null } }),
    });
    const s3 = makeSession({
      id: '3', createdAt: 3, clubShortName: '7I',
      analysis: makeAnalysis({ metrics: { spineAngleEstimate: 30, shoulderTiltEstimate: 5, centerShiftProxy: 2, headMovementProxy: 3, backswingTimeSec: 1.5, downswingTimeSec: 0.5, tempoRatio: 2.4 } }),
    });
    const legacy = makeSession({ id: '4', createdAt: 4 });
    const trends = computeClubTrends([s3, s1, legacy, s2]);
    const iron = trends.find((t) => t.club === '7I')!;
    expect(iron.sessionCount).toBe(3);
    expect(iron.tempoValues).toEqual([3, null, 2.4]);
    expect(iron.latestTempo).toBe(2.4);
    expect(iron.tempoDelta).toBeCloseTo(-0.6, 10);
    expect(trends.find((t) => t.club === 'Unknown')?.sessionCount).toBe(1);
    expect(trends[0].club).toBe('7I'); // most sessions first
  });

  it('formats bytes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.0 MB');
    expect(formatBytes(Number.NaN)).toBe('—');
  });
});

describe('practice plan', () => {
  const drills = [
    { name: 'Tempo 3:1', focus: 'rhythm' },
    { name: 'Gate drill', focus: 'path' },
  ];

  it('rotates drills over consecutive days', () => {
    const plan = buildPracticePlan(drills, '2026-12-16', 3);
    expect(plan.map((p) => p.date)).toEqual(['2026-12-16', '2026-12-17', '2026-12-18']);
    expect(plan.map((p) => p.drill.name)).toEqual(['Tempo 3:1', 'Gate drill', 'Tempo 3:1']);
  });

  it('returns empty for no drills or a bad date', () => {
    expect(buildPracticePlan([], '2026-12-16')).toEqual([]);
    expect(buildPracticePlan(drills, 'not-a-date')).toEqual([]);
  });

  it('persists done-state through injected storage', () => {
    const map = new Map<string, string>();
    const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); } };
    setDayDone('2026-12-16', true, storage);
    expect(loadDoneDays(storage).has('2026-12-16')).toBe(true);
    setDayDone('2026-12-16', false, storage);
    expect(loadDoneDays(storage).has('2026-12-16')).toBe(false);
  });

  it('isoDate pads month/day', () => {
    expect(isoDate(new Date(2026, 0, 5, 12))).toBe('2026-01-05');
  });
});

describe('share report', () => {
  it('builds card lines with gated metrics as dashes', () => {
    const lines = shareCardLines(makeAnalysis({
      metrics: { spineAngleEstimate: null, shoulderTiltEstimate: null, centerShiftProxy: null, headMovementProxy: null, backswingTimeSec: null, downswingTimeSec: null, tempoRatio: null },
    }), '7I');
    expect(lines[0]).toContain('7I');
    expect(lines.some((l) => l.includes('Tempo: —'))).toBe(true);
  });

  it('escapes HTML in file names and phase names', () => {
    expect(escapeHtml('<script>"x"</script>')).toContain('&lt;script&gt;');
    const html = buildReportHtml(makeSession({ fileName: '<b>swing</b>.mp4' }));
    expect(html).toContain('&lt;b&gt;swing&lt;/b&gt;.mp4');
    expect(html).not.toContain('<b>swing</b>');
    expect(html).toContain('Tempo ratio');
  });
});

describe('parseImportedSession', () => {
  it('accepts a valid export and assigns a fresh id, keeping createdAt', () => {
    const original = makeSession({ id: 'original-id', createdAt: 4242, clubShortName: 'PW' });
    const parsed = parseImportedSession(JSON.stringify(original));
    expect(parsed.id).not.toBe('original-id');
    expect(parsed.createdAt).toBe(4242);
    expect(parsed.clubShortName).toBe('PW');
    expect(parsed.analysis.poseFrames).toEqual([]);
  });

  it('rejects invalid JSON and wrong shapes with readable errors', () => {
    expect(() => parseImportedSession('{nope')).toThrow(/not valid JSON/);
    expect(() => parseImportedSession('{"hello":1}')).toThrow(/missing its analysis/);
    expect(() => parseImportedSession(JSON.stringify({ analysis: { poseFrames: [] } }))).toThrow(/missing detected phases/);
  });
});
