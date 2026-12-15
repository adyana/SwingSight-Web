import { PersistedSwingSession } from '../types/swingAnalysis';

const DATABASE_NAME = 'swingsight';
const STORE_NAME = 'swing-sessions';
const VIDEO_STORE_NAME = 'swing-videos';
const DATABASE_VERSION = 2;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onerror = () => reject(request.error);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
      if (!request.result.objectStoreNames.contains(VIDEO_STORE_NAME)) {
        request.result.createObjectStore(VIDEO_STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
  });
}

function transact(
  database: IDBDatabase,
  stores: string[],
  mode: IDBTransactionMode,
  run: (tx: IDBTransaction) => void,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const tx = database.transaction(stores, mode);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    run(tx);
  });
}

/**
 * Persist a session and (when provided) its source video blob, so the
 * session can be reopened with skeleton playback intact. Sessions saved
 * before v2 have no video blob and reopen with analysis data only.
 */
export async function saveSwingSession(
  session: PersistedSwingSession,
  videoBlob?: Blob,
): Promise<void> {
  if (!('indexedDB' in window)) return;
  const database = await openDatabase();
  const stores = videoBlob ? [STORE_NAME, VIDEO_STORE_NAME] : [STORE_NAME];
  await transact(database, stores, 'readwrite', (tx) => {
    tx.objectStore(STORE_NAME).put(session);
    if (videoBlob) {
      tx.objectStore(VIDEO_STORE_NAME).put({ id: session.id, blob: videoBlob });
    }
  });
  database.close();
}

export async function loadSwingSessions(): Promise<PersistedSwingSession[]> {
  if (!('indexedDB' in window)) return [];
  const database = await openDatabase();
  const sessions = await new Promise<PersistedSwingSession[]>((resolve, reject) => {
    const request = database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  database.close();
  return sessions.sort((a, b) => b.createdAt - a.createdAt);
}

/** Load the stored source video for a session, or null for legacy sessions. */
export async function loadSwingVideo(id: string): Promise<Blob | null> {
  if (!('indexedDB' in window)) return null;
  const database = await openDatabase();
  const record = await new Promise<{ id: string; blob: Blob } | undefined>((resolve, reject) => {
    const request = database.transaction(VIDEO_STORE_NAME, 'readonly').objectStore(VIDEO_STORE_NAME).get(id);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  database.close();
  return record?.blob ?? null;
}

export async function clearSwingSessions(): Promise<void> {
  if (!('indexedDB' in window)) return;
  const database = await openDatabase();
  await transact(database, [STORE_NAME, VIDEO_STORE_NAME], 'readwrite', (tx) => {
    tx.objectStore(STORE_NAME).clear();
    tx.objectStore(VIDEO_STORE_NAME).clear();
  });
  database.close();
}

export async function deleteSwingSession(id: string): Promise<void> {
  if (!('indexedDB' in window)) return;
  const database = await openDatabase();
  await transact(database, [STORE_NAME, VIDEO_STORE_NAME], 'readwrite', (tx) => {
    tx.objectStore(STORE_NAME).delete(id);
    tx.objectStore(VIDEO_STORE_NAME).delete(id);
  });
  database.close();
}
