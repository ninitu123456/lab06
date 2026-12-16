import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { createMemoryOutbox, openOutbox, OUTBOX_DB_NAME, OUTBOX_DB_VERSION } from './outbox';
import type { OutboxEntry } from '../types/outbox';

const entry = (over: Partial<OutboxEntry> = {}): OutboxEntry => ({
  clientRequestId: '7d444840-9dc0-41d4-a716-446655440000',
  authorUid: 'uid-tu',
  username: 'tu_test',
  caption: 'Bài lúc mất mạng',
  status: 'pending',
  attempts: 0,
  createdAt: '2026-12-16T08:00:00.000Z',
  ...over,
});
const ID_2 = '11111111-1111-4111-8111-111111111111';

/** Ghi thẳng vào DB, bỏ qua kiểm tra của app: mô phỏng dữ liệu hỏng hoặc do bản app cũ để lại. */
async function writeRaw(factory: IDBFactory, row: object) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = factory.open(OUTBOX_DB_NAME, OUTBOX_DB_VERSION);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  await new Promise<void>((resolve) => {
    const tx = db.transaction('posts', 'readwrite');
    tx.objectStore('posts').put(row);
    tx.oncomplete = () => resolve();
  });
  db.close();
}

describe.each([
  ['IndexedDB', () => openOutbox(new IDBFactory())],
  ['memory fallback', async () => createMemoryOutbox()],
])('outbox store (%s)', (_name, open) => {
  it('stores one row per clientRequestId: writing again updates it', async () => {
    const store = await open();
    await store.put(entry());
    await store.put(entry({ status: 'failed', attempts: 5, lastError: 'HTTP 500' }));
    expect(await store.list('uid-tu')).toEqual([entry({ status: 'failed', attempts: 5, lastError: 'HTTP 500' })]);
  });

  it('lists only the posts of the given user, oldest first', async () => {
    const store = await open();
    await store.put(entry({ createdAt: '2026-12-16T09:00:00.000Z' }));
    await store.put(entry({ clientRequestId: ID_2, createdAt: '2026-12-16T07:00:00.000Z' }));
    await store.put(entry({ clientRequestId: '22222222-2222-4222-8222-222222222222', authorUid: 'uid-an' }));
    const ids = (await store.list('uid-tu')).map((row) => row.clientRequestId);
    expect(ids).toEqual([ID_2, entry().clientRequestId]);
  });

  it('removes a post and reports a missing one as null', async () => {
    const store = await open();
    await store.put(entry());
    await store.remove(entry().clientRequestId);
    expect(await store.get(entry().clientRequestId)).toBeNull();
    expect(await store.list('uid-tu')).toEqual([]);
  });

  it('refuses to store an entry that breaks the schema', async () => {
    const store = await open();
    await expect(store.put(entry({ caption: '   ' }))).rejects.toThrow();
    expect(await store.list('uid-tu')).toEqual([]);
  });
});

describe('outbox persistence', () => {
  it('still has the queued post after the database is reopened (page reload)', async () => {
    const factory = new IDBFactory();
    await (await openOutbox(factory)).put(entry());
    expect(await (await openOutbox(factory)).list('uid-tu')).toEqual([entry()]);
  });

  it('skips a corrupt row instead of blocking the other queued posts', async () => {
    const factory = new IDBFactory();
    const store = await openOutbox(factory);
    await store.put(entry());
    await writeRaw(factory, { clientRequestId: ID_2, authorUid: 'uid-tu', status: 'unknown' });
    expect(await store.list('uid-tu')).toEqual([entry()]);
    expect(await store.get(ID_2)).toBeNull();
  });
});
