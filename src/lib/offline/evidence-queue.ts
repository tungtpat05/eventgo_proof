import type { CapturedPhoto } from '@/features/evidence/components/camera-uploader';

export type QueuedDraftStatus = 'PENDING_SYNC' | 'SYNCING' | 'FAILED';

export interface QueuedEvidenceDraft {
  id: string;
  campaignId: string;
  boothId: string;
  checklistItemId: string;
  checklistTitle: string;
  notes: string;
  photos: CapturedPhoto[];
  createdAt: string;
  status: QueuedDraftStatus;
  errorMessage?: string;
}

export interface EvidenceDraftStorage {
  save(draft: QueuedEvidenceDraft): Promise<void>;
  listByBooth(boothId: string): Promise<QueuedEvidenceDraft[]>;
  getById(id: string): Promise<QueuedEvidenceDraft | undefined>;
  remove(id: string): Promise<void>;
  updateStatus(id: string, status: QueuedDraftStatus, errorMessage?: string): Promise<void>;
}

export interface FlushDraftSubmitResult {
  success: boolean;
  error?: string;
  errorCode?: string;
}

export interface FlushBoothDraftsResult {
  syncedCount: number;
  failedCount: number;
  remainingDrafts: QueuedEvidenceDraft[];
}

const DB_NAME = 'eventgo_offline_evidence';
const DB_VERSION = 1;
const STORE_NAME = 'drafts';
const BOOTH_INDEX = 'by_boothId';

const NON_NETWORK_ERROR_CODES = new Set([
  'ERR_GPS_COORDINATES_REQUIRED',
  'ERR_EVIDENCE_PHOTOS_REQUIRED',
  'ERR_FORBIDDEN',
  'ERR_UNAUTHORIZED',
  'ERR_CLOUDINARY_NOT_CONFIGURED',
  'ERR_INVALID_INPUT',
  'ERR_NOT_FOUND',
  'ERR_RLS_VIOLATION',
  'ERR_REVISION_NOTES_REQUIRED',
]);

const NETWORK_ERROR_PATTERNS = [
  /failed to fetch/i,
  /networkerror/i,
  /network request failed/i,
  /load failed/i,
  /fetch failed/i,
  /err_network/i,
  /err_internet_disconnected/i,
  /econnrefused/i,
  /econnreset/i,
  /etimedout/i,
  /enotfound/i,
];

function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openDraftDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex(BOOTH_INDEX, 'boothId', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

function runStoreTransaction<T>(
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return openDraftDatabase().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, mode);
        const store = tx.objectStore(STORE_NAME);
        let requestResult: T;
        let hasResult = false;

        const req = executor(store);
        req.onsuccess = () => {
          requestResult = req.result;
          hasResult = true;
        };
        req.onerror = () => {
          reject(req.error ?? new Error('IndexedDB request failed'));
        };

        tx.oncomplete = () => {
          db.close();
          resolve(hasResult ? requestResult : (undefined as T));
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error ?? new Error('IndexedDB transaction failed'));
        };
        tx.onabort = () => {
          db.close();
          reject(tx.error ?? new Error('IndexedDB transaction aborted'));
        };
      })
  );
}

function createIndexedDbDraftStorage(): EvidenceDraftStorage {
  return {
    async save(draft: QueuedEvidenceDraft): Promise<void> {
      if (!isIndexedDbAvailable()) return;
      await runStoreTransaction('readwrite', (store) => store.put(draft));
    },

    async listByBooth(boothId: string): Promise<QueuedEvidenceDraft[]> {
      if (!isIndexedDbAvailable()) return [];
      const db = await openDraftDatabase();
      return new Promise<QueuedEvidenceDraft[]>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.indexNames.contains(BOOTH_INDEX)
          ? store.index(BOOTH_INDEX).getAll(boothId)
          : store.getAll();

        let rows: QueuedEvidenceDraft[] = [];
        req.onsuccess = () => {
          const raw = (req.result as QueuedEvidenceDraft[] | undefined) || [];
          rows = raw
            .filter((item) => item.boothId === boothId)
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        };
        req.onerror = () => reject(req.error ?? new Error('Failed to list offline drafts'));

        tx.oncomplete = () => {
          db.close();
          resolve(rows);
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error ?? new Error('IndexedDB read transaction failed'));
        };
        tx.onabort = () => {
          db.close();
          reject(tx.error ?? new Error('IndexedDB read transaction aborted'));
        };
      });
    },

    async getById(id: string): Promise<QueuedEvidenceDraft | undefined> {
      if (!isIndexedDbAvailable()) return undefined;
      return runStoreTransaction<QueuedEvidenceDraft | undefined>('readonly', (store) =>
        store.get(id)
      );
    },

    async remove(id: string): Promise<void> {
      if (!isIndexedDbAvailable()) return;
      await runStoreTransaction('readwrite', (store) => store.delete(id));
    },

    async updateStatus(
      id: string,
      status: QueuedDraftStatus,
      errorMessage?: string
    ): Promise<void> {
      if (!isIndexedDbAvailable()) return;
      const db = await openDraftDatabase();
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const getReq = store.get(id);

        getReq.onsuccess = () => {
          const existing = getReq.result as QueuedEvidenceDraft | undefined;
          if (!existing) return;
          const updated: QueuedEvidenceDraft = {
            ...existing,
            status,
            errorMessage,
          };
          store.put(updated);
        };
        getReq.onerror = () => reject(getReq.error ?? new Error('Failed to read draft for update'));

        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error ?? new Error('IndexedDB update transaction failed'));
        };
        tx.onabort = () => {
          db.close();
          reject(tx.error ?? new Error('IndexedDB update transaction aborted'));
        };
      });
    },
  };
}

const defaultDraftStorage: EvidenceDraftStorage = createIndexedDbDraftStorage();

export async function saveOfflineDraft(
  draft: QueuedEvidenceDraft,
  storage: EvidenceDraftStorage = defaultDraftStorage
): Promise<void> {
  await storage.save(draft);
}

export async function listOfflineDraftsByBooth(
  boothId: string,
  storage: EvidenceDraftStorage = defaultDraftStorage
): Promise<QueuedEvidenceDraft[]> {
  return storage.listByBooth(boothId);
}

export async function removeOfflineDraft(
  id: string,
  storage: EvidenceDraftStorage = defaultDraftStorage
): Promise<void> {
  await storage.remove(id);
}

export async function updateOfflineDraftStatus(
  id: string,
  status: QueuedDraftStatus,
  errorMessage?: string,
  storage: EvidenceDraftStorage = defaultDraftStorage
): Promise<void> {
  await storage.updateStatus(id, status, errorMessage);
}

/**
 * Determines whether a submission failure is a retryable offline/network error.
 * Validation, authorization, and server configuration rejections always return false.
 */
export function isNetworkSubmitFailure(errorOrResult: unknown): boolean {
  if (errorOrResult && typeof errorOrResult === 'object') {
    const record = errorOrResult as {
      success?: unknown;
      errorCode?: unknown;
      error?: unknown;
    };
    if (typeof record.errorCode === 'string') {
      if (NON_NETWORK_ERROR_CODES.has(record.errorCode) || record.errorCode.startsWith('VAL_')) {
        return false;
      }
    }
    if (record.success === false) {
      return false;
    }
  }

  if (errorOrResult instanceof Error) {
    if (NON_NETWORK_ERROR_CODES.has(errorOrResult.message)) {
      return false;
    }
    if (NETWORK_ERROR_PATTERNS.some((pattern) => pattern.test(errorOrResult.message))) {
      return true;
    }
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }

  return false;
}

export async function flushBoothDrafts(
  boothId: string,
  submitFn: (draft: QueuedEvidenceDraft) => Promise<FlushDraftSubmitResult>,
  storage: EvidenceDraftStorage = defaultDraftStorage
): Promise<FlushBoothDraftsResult> {
  const drafts = await listOfflineDraftsByBooth(boothId, storage);
  if (drafts.length === 0) {
    return { syncedCount: 0, failedCount: 0, remainingDrafts: [] };
  }

  let syncedCount = 0;
  let failedCount = 0;

  for (const draft of drafts) {
    await updateOfflineDraftStatus(draft.id, 'SYNCING', undefined, storage);
    try {
      const res = await submitFn(draft);
      if (res.success) {
        await removeOfflineDraft(draft.id, storage);
        syncedCount++;
      } else {
        await updateOfflineDraftStatus(
          draft.id,
          'FAILED',
          res.error || res.errorCode || 'Sync failed',
          storage
        );
        failedCount++;
      }
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      await updateOfflineDraftStatus(draft.id, 'FAILED', errorMessage || 'Network error', storage);
      failedCount++;
    }
  }

  const remainingDrafts = await listOfflineDraftsByBooth(boothId, storage);
  return {
    syncedCount,
    failedCount,
    remainingDrafts,
  };
}
