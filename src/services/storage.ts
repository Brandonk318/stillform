import type { OfflinePackMeta, PhotoJournalEntry, Routine, UserState } from '../types/domain';

const STATE_KEY = 'stillform_user_state_v1';
const DB_NAME = 'stillform_local_db';
const DB_VERSION = 1;
const STORE_PHOTOS = 'photos';
const STORE_OFFLINE = 'offline_routines';

function hasWindow(): boolean {
  return typeof window !== 'undefined';
}

export function loadUserState(): Partial<UserState> | null {
  if (!hasWindow()) return null;
  try {
    const raw = window.localStorage.getItem(STATE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<UserState>;
  } catch {
    return null;
  }
}

export function saveUserState(state: UserState): void {
  if (!hasWindow()) return;
  try {
    window.localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearUserState(): void {
  if (!hasWindow()) return;
  try {
    window.localStorage.removeItem(STATE_KEY);
  } catch {
    // Ignore
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!hasWindow() || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PHOTOS)) {
        db.createObjectStore(STORE_PHOTOS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_OFFLINE)) {
        db.createObjectStore(STORE_OFFLINE, { keyPath: 'routineId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

// === PHOTO JOURNAL (100% local IndexedDB, zero cloud upload) ===
export async function listPhotos(): Promise<PhotoJournalEntry[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PHOTOS, 'readonly');
      const req = tx.objectStore(STORE_PHOTOS).getAll();
      req.onsuccess = () => {
        const items = (req.result as PhotoJournalEntry[]) ?? [];
        items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function savePhoto(entry: PhotoJournalEntry): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PHOTOS, 'readwrite');
    tx.objectStore(STORE_PHOTOS).put(entry);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deletePhoto(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PHOTOS, 'readwrite');
    tx.objectStore(STORE_PHOTOS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllPhotos(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PHOTOS, 'readwrite');
      tx.objectStore(STORE_PHOTOS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

// === OFFLINE ROUTINE PACKS ===
type StoredOfflinePack = OfflinePackMeta & { routine: Routine };

export async function listOfflinePacks(): Promise<OfflinePackMeta[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_OFFLINE, 'readonly');
      const req = tx.objectStore(STORE_OFFLINE).getAll();
      req.onsuccess = () => {
        const rows = (req.result as StoredOfflinePack[]) ?? [];
        resolve(
          rows
            .map(({ routine: _r, ...meta }) => meta)
            .sort((a, b) => b.savedAt.localeCompare(a.savedAt)),
        );
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function getOfflineRoutine(routineId: string): Promise<Routine | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_OFFLINE, 'readonly');
      const req = tx.objectStore(STORE_OFFLINE).get(routineId);
      req.onsuccess = () => {
        const row = req.result as StoredOfflinePack | undefined;
        resolve(row?.routine ?? null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveOfflineRoutine(
  routine: Routine,
  source: OfflinePackMeta['source'] = 'daily',
): Promise<OfflinePackMeta> {
  const serialized = JSON.stringify(routine);
  const meta: OfflinePackMeta = {
    routineId: routine.id,
    title: routine.title,
    savedAt: new Date().toISOString(),
    stepCount: routine.steps.length,
    totalMinutes: routine.totalMinutes,
    approxKb: Math.max(1, Math.round(serialized.length / 1024)),
    source,
    hub: routine.hub,
    programId: routine.programId,
    programDay: routine.programDay,
    customWorkoutId: routine.customWorkoutId,
  };
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_OFFLINE, 'readwrite');
    tx.objectStore(STORE_OFFLINE).put({ ...meta, routine });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return meta;
}

export async function saveOfflineRoutinesBatch(
  routines: Routine[],
  source: OfflinePackMeta['source'] = 'bootcamp',
): Promise<OfflinePackMeta[]> {
  const db = await openDb();
  const metas: OfflinePackMeta[] = [];
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_OFFLINE, 'readwrite');
    const store = tx.objectStore(STORE_OFFLINE);
    for (const routine of routines) {
      const serialized = JSON.stringify(routine);
      const meta: OfflinePackMeta = {
        routineId: routine.id,
        title: routine.title,
        savedAt: new Date().toISOString(),
        stepCount: routine.steps.length,
        totalMinutes: routine.totalMinutes,
        approxKb: Math.max(1, Math.round(serialized.length / 1024)),
        source,
        hub: routine.hub,
        programId: routine.programId,
        programDay: routine.programDay,
        customWorkoutId: routine.customWorkoutId,
      };
      metas.push(meta);
      store.put({ ...meta, routine });
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return metas;
}

export async function deleteOfflineRoutine(routineId: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_OFFLINE, 'readwrite');
    tx.objectStore(STORE_OFFLINE).delete(routineId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearAllOfflinePacks(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_OFFLINE, 'readwrite');
      tx.objectStore(STORE_OFFLINE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore
  }
}

export async function estimateStorageUsageKb(): Promise<{ usedKb: number; quotaMb: number | null }> {
  if (hasWindow() && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      return {
        usedKb: Math.round((est.usage ?? 0) / 1024),
        quotaMb: est.quota ? Math.round(est.quota / (1024 * 1024)) : null,
      };
    } catch {
      // fallback below
    }
  }
  const stateSize = hasWindow() ? (window.localStorage.getItem(STATE_KEY)?.length ?? 0) : 0;
  return { usedKb: Math.max(1, Math.round(stateSize / 1024)), quotaMb: null };
}
