// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { saveSwingSession, loadSwingSessions, deleteSwingSession, loadSwingVideo } from '../swingSessionStore';
import type { PersistedSwingSession } from '../../types/swingAnalysis';

/* ─────────────────────────────────────────────────────────────
 * Minimal in-memory IndexedDB mock (enough for our store):
 * - open() with onupgradeneeded / onsuccess
 * - objectStore with keyPath 'id', supporting put/getAll/delete
 * ───────────────────────────────────────────────────────────── */
class MockRequest {
  result: unknown = null;
  error: unknown = null;
  onsuccess: ((ev: unknown) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  onupgradeneeded: ((ev: unknown) => void) | null = null;
}

class MockObjectStore {
  data: Map<string, unknown>;
  keyPath: string;
  tx: MockTransaction | null = null;
  constructor(data: Map<string, unknown>, keyPath: string) {
    this.data = data;
    this.keyPath = keyPath;
  }
  put(value: { id: string }) {
    this.data.set(String(value.id), value);
    queueMicrotask(() => this.tx?.oncomplete?.());
    return this.#done();
  }
  get(id: string) {
    const req = new MockRequest();
    req.result = this.data.get(String(id));
    queueMicrotask(() => req.onsuccess?.(null));
    return req;
  }
  clear() {
    this.data.clear();
    queueMicrotask(() => this.tx?.oncomplete?.());
    return this.#done();
  }
  getAll() {
    const req = new MockRequest();
    req.result = Array.from(this.data.values());
    queueMicrotask(() => req.onsuccess?.(null));
    return req;
  }
  delete(id: string) {
    this.data.delete(String(id));
    queueMicrotask(() => this.tx?.oncomplete?.());
    return this.#done();
  }
  #done() {
    const req = new MockRequest();
    queueMicrotask(() => req.onsuccess?.(null));
    return req;
  }
}

class MockTransaction {
  error: unknown = null;
  oncomplete: (() => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  objectStoreNames: string[];
  stores: Record<string, MockObjectStore>;
  constructor(stores: Record<string, MockObjectStore>, names: string[]) {
    this.stores = stores;
    this.objectStoreNames = names;
    // Link each store back to its owning transaction so put/delete can fire oncomplete.
    Object.values(stores).forEach((s) => (s.tx = this));
  }
  objectStore(name: string) {
    return this.stores[name];
  }
}

const dbData = new Map<string, unknown>();
const videoData = new Map<string, unknown>();

// Rebuild a minimal IDBDatabase-like object
function makeDatabase() {
  const store = new MockObjectStore(dbData, 'id');
  const videoStore = new MockObjectStore(videoData, 'id');
  const tx = new MockTransaction(
    { 'swing-sessions': store, 'swing-videos': videoStore },
    ['swing-sessions', 'swing-videos'],
  );
  const db = {
    objectStoreNames: { contains: () => true },
    createObjectStore: () => store,
    transaction: () => tx,
    close: () => {},
  };
  return db;
}

const indexedDBMock = {
  open: () => {
    const req = new MockRequest();
    // Simulate the initial upgrade then success.
    queueMicrotask(() => {
      req.result = makeDatabase();
      if (req.onupgradeneeded) req.onupgradeneeded(null);
      req.onsuccess?.(null);
    });
    return req;
  },
};

// Force-replace whatever indexedDB jsdom exposes on the window/global.
Object.defineProperty(globalThis, 'indexedDB', {
  value: indexedDBMock,
  configurable: true,
  writable: true,
});
Object.defineProperty(window, 'indexedDB', {
  value: indexedDBMock,
  configurable: true,
  writable: true,
});

function makeSession(id: string): PersistedSwingSession {
  return {
    id,
    createdAt: Date.now(),
    source: 'upload',
    perspective: 'DTL',
    fileName: `${id}.mp4`,
    analysis: {
      id: `analysis-${id}`,
      createdAt: Date.now(),
      source: 'upload',
      perspective: 'DTL',
      durationSec: 2,
      trimStartSec: 0,
      trimEndSec: 2,
      poseFrames: [],
      phases: [],
      metrics: { spineAngleEstimate: null, shoulderTiltEstimate: null, centerShiftProxy: null, headMovementProxy: null, backswingTimeSec: null, downswingTimeSec: null, tempoRatio: null },
      quality: { score: 90, poseDetectionRate: 1, averageLandmarkConfidence: 0.9, sampledFrames: 10, detectedFrames: 10, messages: [] },
    },
  };
}

describe('swingSessionStore', () => {
  beforeEach(() => {
    dbData.clear();
    videoData.clear();
  });

  it('saves and loads a session', async () => {
    const s = makeSession('abc');
    await saveSwingSession(s);
    const loaded = await loadSwingSessions();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].id).toBe('abc');
  });

  it('loads sessions sorted newest-first', async () => {
    const older = makeSession('older');
    older.createdAt = 1000;
    const newer = makeSession('newer');
    newer.createdAt = 2000;
    await saveSwingSession(older);
    await saveSwingSession(newer);
    const loaded = await loadSwingSessions();
    expect(loaded.map((s) => s.id)).toEqual(['newer', 'older']);
  });

  it('deleteSwingSession removes a session from storage', async () => {
    await saveSwingSession(makeSession('keep'));
    await saveSwingSession(makeSession('drop'));
    expect(await loadSwingSessions()).toHaveLength(2);

    await deleteSwingSession('drop');
    const remaining = await loadSwingSessions();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe('keep');
  });

  it('deleteSwingSession is a no-op for a non-existent id', async () => {
    await saveSwingSession(makeSession('only'));
    await deleteSwingSession('missing');
    expect(await loadSwingSessions()).toHaveLength(1);
  });

  it('stores and loads the source video blob alongside the session', async () => {
    const blob = new Blob(['fake-video'], { type: 'video/mp4' });
    await saveSwingSession(makeSession('with-video'), blob);
    const loaded = await loadSwingVideo('with-video');
    expect(loaded).toBe(blob);
  });

  it('returns null video for sessions saved without a blob (legacy v1)', async () => {
    await saveSwingSession(makeSession('legacy'));
    expect(await loadSwingVideo('legacy')).toBeNull();
    expect(await loadSwingVideo('never-existed')).toBeNull();
  });

  it('deleteSwingSession also removes the stored video', async () => {
    const blob = new Blob(['fake-video'], { type: 'video/mp4' });
    await saveSwingSession(makeSession('to-delete'), blob);
    expect(await loadSwingVideo('to-delete')).toBe(blob);
    await deleteSwingSession('to-delete');
    expect(await loadSwingVideo('to-delete')).toBeNull();
  });

  it('no-ops gracefully when IndexedDB is unavailable', async () => {
    // Simulate a browser/context without IndexedDB support.
    const original = (globalThis as Record<string, unknown>).indexedDB;
    Reflect.deleteProperty(globalThis, 'indexedDB');
    Reflect.deleteProperty(window, 'indexedDB');

    await expect(saveSwingSession(makeSession('noop'))).resolves.toBeUndefined();
    expect(await loadSwingSessions()).toEqual([]);
    await expect(deleteSwingSession('noop')).resolves.toBeUndefined();

    // Restore so subsequent tests are unaffected.
    Object.defineProperty(globalThis, 'indexedDB', {
      value: original,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(window, 'indexedDB', {
      value: original,
      configurable: true,
      writable: true,
    });
  });
});
