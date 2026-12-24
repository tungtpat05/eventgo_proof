import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  QueuedEvidenceDraft,
  EvidenceDraftStorage,
  saveOfflineDraft,
  listOfflineDraftsByBooth,
  removeOfflineDraft,
  updateOfflineDraftStatus,
  isNetworkSubmitFailure,
  flushBoothDrafts,
} from '../src/lib/offline/evidence-queue';
import type { CapturedPhoto } from '../src/features/evidence/components/camera-uploader';

function makePhoto(id: string): CapturedPhoto {
  return {
    id,
    dataUrl: `data:image/jpeg;base64,photo-${id}`,
    fileSizeBytes: 1024,
    latitude: 10.7769,
    longitude: 106.7009,
    locationAccuracy: 12,
    capturedAt: '2026-12-24T10:00:00.000Z',
  };
}

function makeDraft(overrides: Partial<QueuedEvidenceDraft> & { id: string }): QueuedEvidenceDraft {
  return {
    campaignId: 'camp-1',
    boothId: 'booth-1',
    checklistItemId: 'item-1',
    checklistTitle: 'Backdrop Check',
    notes: 'Good lighting',
    photos: [makePhoto('p-1')],
    createdAt: '2026-12-24T10:00:00.000Z',
    status: 'PENDING_SYNC',
    ...overrides,
  };
}

function createMockStorage(): {
  storage: EvidenceDraftStorage;
  statusHistory: Array<{ id: string; status: QueuedEvidenceDraft['status']; errorMessage?: string }>;
} {
  const map = new Map<string, QueuedEvidenceDraft>();
  const statusHistory: Array<{ id: string; status: QueuedEvidenceDraft['status']; errorMessage?: string }> = [];

  const storage: EvidenceDraftStorage = {
    async save(draft) {
      map.set(draft.id, { ...draft, photos: [...draft.photos] });
    },
    async listByBooth(boothId) {
      return Array.from(map.values())
        .filter((d) => d.boothId === boothId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((d) => ({ ...d, photos: [...d.photos] }));
    },
    async getById(id) {
      const found = map.get(id);
      return found ? { ...found, photos: [...found.photos] } : undefined;
    },
    async remove(id) {
      map.delete(id);
    },
    async updateStatus(id, status, errorMessage) {
      statusHistory.push({ id, status, errorMessage });
      const existing = map.get(id);
      if (!existing) return;
      map.set(id, {
        ...existing,
        status,
        errorMessage,
      });
    },
  };

  return { storage, statusHistory };
}

test('offline queue falls back gracefully when indexedDB is unavailable', async () => {
  assert.equal(typeof indexedDB, 'undefined');

  const draft = makeDraft({ id: 'draft-node-1' });
  await assert.doesNotReject(async () => {
    await saveOfflineDraft(draft);
    const list = await listOfflineDraftsByBooth('booth-1');
    assert.deepEqual(list, []);
    await updateOfflineDraftStatus('draft-node-1', 'SYNCING');
    await removeOfflineDraft('draft-node-1');
    const flushRes = await flushBoothDrafts('booth-1', async () => ({ success: true }));
    assert.deepEqual(flushRes, { syncedCount: 0, failedCount: 0, remainingDrafts: [] });
  });
});

test('saveOfflineDraft and listOfflineDraftsByBooth isolate drafts by boothId in FIFO order', async () => {
  const { storage } = createMockStorage();

  await saveOfflineDraft(makeDraft({ id: 'd2', boothId: 'booth-a', createdAt: '2026-12-24T10:02:00.000Z' }), storage);
  await saveOfflineDraft(makeDraft({ id: 'd1', boothId: 'booth-a', createdAt: '2026-12-24T10:01:00.000Z' }), storage);
  await saveOfflineDraft(makeDraft({ id: 'd3', boothId: 'booth-b', createdAt: '2026-12-24T10:00:00.000Z' }), storage);

  const boothADrafts = await listOfflineDraftsByBooth('booth-a', storage);
  assert.deepEqual(boothADrafts.map((d) => d.id), ['d1', 'd2']);

  const boothBDrafts = await listOfflineDraftsByBooth('booth-b', storage);
  assert.deepEqual(boothBDrafts.map((d) => d.id), ['d3']);
});

test('isNetworkSubmitFailure classifies offline/network failures vs server validation & auth rejections', () => {
  const serverRejections = [
    { success: false, errorCode: 'ERR_GPS_COORDINATES_REQUIRED', error: 'Missing GPS' },
    { success: false, errorCode: 'ERR_EVIDENCE_PHOTOS_REQUIRED', error: 'Missing photos' },
    { success: false, errorCode: 'ERR_FORBIDDEN', error: 'Forbidden' },
    { success: false, errorCode: 'ERR_UNAUTHORIZED', error: 'Unauthorized' },
    { success: false, errorCode: 'ERR_CLOUDINARY_NOT_CONFIGURED', error: 'Cloudinary missing' },
  ];

  for (const res of serverRejections) {
    assert.equal(isNetworkSubmitFailure(res), false, `Must NOT queue ${res.errorCode}`);
  }

  assert.equal(isNetworkSubmitFailure(new TypeError('Failed to fetch')), true);
  assert.equal(isNetworkSubmitFailure(new TypeError('NetworkError when attempting to fetch resource')), true);
  assert.equal(isNetworkSubmitFailure(new Error('fetch failed')), true);
  assert.equal(isNetworkSubmitFailure(new Error('ERR_FORBIDDEN')), false);

  const origNavigator = globalThis.navigator;
  try {
    Object.defineProperty(globalThis, 'navigator', {
      value: { onLine: false },
      configurable: true,
    });
    assert.equal(isNetworkSubmitFailure(new Error('Request aborted')), true);
    assert.equal(isNetworkSubmitFailure({ success: false, errorCode: 'ERR_FORBIDDEN', error: 'Forbidden' }), false);
  } finally {
    Object.defineProperty(globalThis, 'navigator', {
      value: origNavigator,
      configurable: true,
    });
  }
});

test('flushBoothDrafts processes drafts sequentially, sets SYNCING before submit, removes on success, and retains photos on failure', async () => {
  const { storage, statusHistory } = createMockStorage();

  const draft1 = makeDraft({
    id: 'draft-1',
    boothId: 'booth-seq',
    checklistItemId: 'item-1',
    photos: [makePhoto('p-1'), makePhoto('p-2')],
    createdAt: '2026-12-24T10:00:00.000Z',
  });
  const draft2 = makeDraft({
    id: 'draft-2',
    boothId: 'booth-seq',
    checklistItemId: 'item-2',
    photos: [makePhoto('p-3')],
    createdAt: '2026-12-24T10:01:00.000Z',
  });
  const draft3 = makeDraft({
    id: 'draft-3',
    boothId: 'booth-seq',
    checklistItemId: 'item-3',
    photos: [makePhoto('p-4')],
    createdAt: '2026-12-24T10:02:00.000Z',
  });

  await saveOfflineDraft(draft1, storage);
  await saveOfflineDraft(draft2, storage);
  await saveOfflineDraft(draft3, storage);

  const executionOrder: string[] = [];
  let inFlightCount = 0;
  let maxConcurrent = 0;

  const result = await flushBoothDrafts(
    'booth-seq',
    async (draft) => {
      inFlightCount++;
      maxConcurrent = Math.max(maxConcurrent, inFlightCount);

      // Verify storage status was already locked to SYNCING before submitFn runs
      const persisted = await storage.getById(draft.id);
      assert.equal(persisted?.status, 'SYNCING', `${draft.id} must be locked to SYNCING before submit`);
      executionOrder.push(draft.id);

      await new Promise((r) => setTimeout(r, 10));
      inFlightCount--;

      if (draft.id === 'draft-1') {
        return { success: true };
      }
      if (draft.id === 'draft-2') {
        return { success: false, errorCode: 'ERR_FORBIDDEN', error: 'Supervisor unassigned' };
      }
      throw new TypeError('Failed to fetch');
    },
    storage
  );

  assert.equal(maxConcurrent, 1, 'flushBoothDrafts must process drafts strictly sequentially');
  assert.deepEqual(executionOrder, ['draft-1', 'draft-2', 'draft-3']);
  assert.equal(result.syncedCount, 1);
  assert.equal(result.failedCount, 2);
  assert.equal(result.remainingDrafts.length, 2);

  // Verify draft-1 removed, draft-2 & draft-3 retained with FAILED status, errorMessage, and intact photos
  assert.equal(await storage.getById('draft-1'), undefined);
  const failed2 = result.remainingDrafts.find((d) => d.id === 'draft-2');
  const failed3 = result.remainingDrafts.find((d) => d.id === 'draft-3');
  assert.equal(failed2?.status, 'FAILED');
  assert.equal(failed2?.errorMessage, 'Supervisor unassigned');
  assert.equal(failed2?.photos.length, 1);
  assert.equal(failed3?.status, 'FAILED');
  assert.ok(failed3?.errorMessage?.includes('Failed to fetch'));
  assert.equal(failed3?.photos.length, 1);

  assert.deepEqual(
    statusHistory.map((s) => `${s.id}:${s.status}`),
    [
      'draft-1:SYNCING',
      'draft-2:SYNCING',
      'draft-2:FAILED',
      'draft-3:SYNCING',
      'draft-3:FAILED',
    ]
  );

  // Retry flush when errors resolve: FAILED drafts are retried and cleared cleanly
  const retryResult = await flushBoothDrafts(
    'booth-seq',
    async () => ({ success: true }),
    storage
  );
  assert.equal(retryResult.syncedCount, 2);
  assert.equal(retryResult.failedCount, 0);
  assert.deepEqual(retryResult.remainingDrafts, []);
});

test('storage errors (e.g. QuotaExceededError) propagate cleanly from saveOfflineDraft and flushBoothDrafts', async () => {
  const quotaErr = new Error('QuotaExceededError: storage limit exceeded');
  const failingStorage: EvidenceDraftStorage = {
    async save() {
      throw quotaErr;
    },
    async listByBooth() {
      throw new Error('IndexedDB unavailable');
    },
    async getById() {
      return undefined;
    },
    async remove() {},
    async updateStatus() {
      throw new Error('IndexedDB write aborted');
    },
  };

  await assert.rejects(
    () => saveOfflineDraft(makeDraft({ id: 'quota-1' }), failingStorage),
    /QuotaExceededError/
  );
  await assert.rejects(
    () => flushBoothDrafts('booth-1', async () => ({ success: true }), failingStorage),
    /IndexedDB unavailable/
  );
});

test('default IndexedDB storage rejects cleanly when listByBooth or updateStatus transaction aborts', async () => {
  const origIndexedDb = (globalThis as { indexedDB?: unknown }).indexedDB;

  const createFakeIndexedDb = () => {
    const fakeDb = {
      objectStoreNames: { contains: () => true },
      transaction: () => {
        const tx: Record<string, unknown> = {
          error: new Error('Transaction aborted by browser'),
          oncomplete: null,
          onerror: null,
          onabort: null,
          objectStore: () => ({
            indexNames: { contains: () => false },
            getAll: () => {
              const req: Record<string, unknown> = { onsuccess: null, onerror: null };
              queueMicrotask(() => {
                if (typeof tx.onabort === 'function') (tx.onabort as () => void)();
              });
              return req;
            },
            get: () => {
              const req: Record<string, unknown> = { onsuccess: null, onerror: null };
              queueMicrotask(() => {
                if (typeof tx.onabort === 'function') (tx.onabort as () => void)();
              });
              return req;
            },
          }),
        };
        return tx;
      },
      close: () => {},
    };

    return {
      open: () => {
        const openReq: Record<string, unknown> = {
          result: fakeDb,
          onupgradeneeded: null,
          onsuccess: null,
          onerror: null,
        };
        queueMicrotask(() => {
          if (typeof openReq.onsuccess === 'function') (openReq.onsuccess as () => void)();
        });
        return openReq;
      },
    };
  };

  try {
    Object.defineProperty(globalThis, 'indexedDB', {
      value: createFakeIndexedDb(),
      configurable: true,
    });

    const withTimeout = <T>(promise: Promise<T>, label: string): Promise<T> =>
      Promise.race([
        promise,
        new Promise<T>((_, reject) =>
          setTimeout(() => reject(new Error(`Timed out waiting for ${label}`)), 200)
        ),
      ]);

    await assert.rejects(
      () => withTimeout(listOfflineDraftsByBooth('booth-abort'), 'listByBooth onabort'),
      /Transaction aborted by browser|IndexedDB read transaction aborted/i
    );
    await assert.rejects(
      () => withTimeout(updateOfflineDraftStatus('draft-abort', 'FAILED', 'err'), 'updateStatus onabort'),
      /Transaction aborted by browser|IndexedDB update transaction aborted/i
    );
  } finally {
    Object.defineProperty(globalThis, 'indexedDB', {
      value: origIndexedDb,
      configurable: true,
    });
  }
});
