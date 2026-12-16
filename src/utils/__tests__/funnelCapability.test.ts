import { describe, it, expect } from 'vitest';
import { readFunnelCounts, recordFunnelEvent } from '../funnel';
import { assessCapabilities } from '../capability';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
  };
}

describe('funnel counters (local-only)', () => {
  it('starts at zero for every event', () => {
    const counts = readFunnelCounts(memoryStorage());
    expect(Object.values(counts).every((v) => v === 0)).toBe(true);
  });

  it('increments only the recorded event and persists', () => {
    const storage = memoryStorage();
    recordFunnelEvent('sample_started', storage);
    recordFunnelEvent('sample_started', storage);
    recordFunnelEvent('analysis_completed', storage);
    const counts = readFunnelCounts(storage);
    expect(counts.sample_started).toBe(2);
    expect(counts.analysis_completed).toBe(1);
    expect(counts.upload_started).toBe(0);
  });

  it('survives corrupt stored JSON', () => {
    const storage = memoryStorage();
    storage.setItem('swingsight.funnel.v1', '{not json');
    expect(readFunnelCounts(storage).analysis_completed).toBe(0);
  });

  it('ignores negative/non-numeric stored values', () => {
    const storage = memoryStorage();
    storage.setItem('swingsight.funnel.v1', JSON.stringify({ sample_started: -5, upload_started: 'x' }));
    const counts = readFunnelCounts(storage);
    expect(counts.sample_started).toBe(0);
    expect(counts.upload_started).toBe(0);
  });

  it('never throws when storage writes fail', () => {
    const throwing = {
      getItem: () => null,
      setItem: () => { throw new Error('quota'); },
    };
    expect(() => recordFunnelEvent('analysis_completed', throwing)).not.toThrow();
  });
});

describe('assessCapabilities', () => {
  it('reports nothing missing for a full-featured browser', () => {
    const report = assessCapabilities({
      hasWebAssembly: true, hasWebGL: true, hasMediaDevices: true, hasIndexedDB: true,
    });
    expect(report.missing).toEqual([]);
  });

  it('names each missing capability', () => {
    const report = assessCapabilities({
      hasWebAssembly: false, hasWebGL: false, hasMediaDevices: false, hasIndexedDB: false,
    });
    expect(report.missing).toHaveLength(4);
    expect(report.missing.join(' ')).toContain('WebAssembly');
    expect(report.missing.join(' ')).toContain('IndexedDB');
  });
});
