import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UploadError } from './mediaUpload';
import { createMemoryOutbox, type OutboxStore } from './outbox';
import { createOutboxEngine, type Draft } from './outboxEngine';
import type { sendPost, SendPostOptions } from './sendPost';
import type { Post } from '../types/post';

const ID = '7d444840-9dc0-41d4-a716-446655440000';
const MEDIA_URL = 'https://res.cloudinary.com/demo/image/upload/v1/evidence-feed/a.png';
const draft: Draft = {
  clientRequestId: ID,
  username: 'tu_test',
  caption: 'Bài',
  media: new File(['x'], 'a.png', { type: 'image/png' }),
};
const saved = (options: SendPostOptions): Post => ({
  _id: 'p1',
  authorUid: 'uid-tu',
  username: 'tu_test',
  caption: options.caption,
  mediaUrl: MEDIA_URL,
  clientRequestId: options.clientRequestId,
  createdAt: '2026-12-16T08:00:00.000Z',
});

function setup(store: OutboxStore = createMemoryOutbox()) {
  let online = true;
  const send = vi.fn<typeof sendPost>(async (options) => saved(options));
  const onSynced = vi.fn<(post: Post) => void>();
  const engine = createOutboxEngine({
    authorUid: 'uid-tu',
    openStore: async () => store,
    getIdToken: async () => 'token',
    onSynced,
    isOnline: () => online,
    send,
  });
  return { engine, store, send, onSynced, setOnline: (value: boolean) => (online = value) };
}

beforeEach(() => {
  vi.stubGlobal('URL', Object.assign(URL, { revokeObjectURL: vi.fn() }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('outbox engine', () => {
  it('sends right away when online and leaves nothing in the queue', async () => {
    const { engine, store, onSynced } = setup();
    await expect(engine.submit(draft)).resolves.toBe('synced');
    expect(onSynced).toHaveBeenCalledTimes(1);
    expect(engine.getSnapshot()).toEqual([]);
    expect(await store.list('uid-tu')).toEqual([]);
  });

  it('only queues the post while offline, without touching the network', async () => {
    const { engine, store, send, setOnline } = setup();
    setOnline(false);
    await expect(engine.submit(draft)).resolves.toBe('queued');
    expect(send).not.toHaveBeenCalled();
    expect(await store.list('uid-tu')).toMatchObject([{ clientRequestId: ID, status: 'pending' }]);
  });

  it('marks the post failed after a timeout, then retry sends the same clientRequestId', async () => {
    const { engine, send } = setup();
    send.mockRejectedValueOnce(new UploadError('Lưu bài quá 15 giây', null, 'timeout'));
    await expect(engine.submit(draft)).resolves.toBe('failed');
    expect(engine.getSnapshot()).toMatchObject([{ status: 'failed', lastError: 'Lưu bài quá 15 giây' }]);

    await expect(engine.retry(ID)).resolves.toBe('synced');
    expect(send.mock.calls.map(([options]) => options.clientRequestId)).toEqual([ID, ID]);
  });

  it('does not upload the image again when only the save step failed', async () => {
    const { engine, send } = setup();
    send.mockImplementationOnce(async (options) => {
      await options.onUploaded?.(MEDIA_URL);
      throw new UploadError('HTTP 500', 500);
    });
    await engine.submit(draft);
    await engine.retry(ID);
    expect(send.mock.calls[1]![0].mediaUrl).toBe(MEDIA_URL);
  });

  it('two sends of the same post at once share one request', async () => {
    const { engine, send } = setup();
    const outcomes = await Promise.all([engine.submit(draft), engine.submit(draft)]);
    expect(outcomes).toEqual(['synced', 'synced']);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('discarding aborts the running request and does not bring the post back', async () => {
    const { engine, store, send, onSynced } = setup();
    send.mockImplementationOnce(
      ({ signal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason));
        }),
    );
    const outcome = engine.submit(draft);
    await vi.waitFor(() => expect(send).toHaveBeenCalled());
    await engine.discard(ID);
    await expect(outcome).resolves.toBe('discarded');
    expect(engine.getSnapshot()).toEqual([]);
    expect(await store.list('uid-tu')).toEqual([]);
    expect(onSynced).not.toHaveBeenCalled();
  });

  it('resumes a post whose previous session closed in the middle of sending', async () => {
    const { engine, store } = setup();
    await store.put({
      clientRequestId: ID,
      authorUid: 'uid-tu',
      username: 'tu_test',
      caption: 'Bài',
      mediaUrl: MEDIA_URL,
      status: 'syncing',
      attempts: 1,
      createdAt: '2026-12-16T08:00:00.000Z',
    });
    await engine.load();
    expect(engine.getSnapshot()).toMatchObject([{ clientRequestId: ID, status: 'pending' }]);
  });

  it('keeps working when the browser refuses to write to the store', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken: OutboxStore = { ...createMemoryOutbox(), put: async () => Promise.reject(new Error('quota')) };
    const { engine, onSynced } = setup(broken);
    await expect(engine.submit(draft)).resolves.toBe('synced');
    expect(onSynced).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalled();
  });
});
