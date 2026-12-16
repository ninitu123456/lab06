import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UploadError } from './mediaUpload';
import { createMemoryOutbox, type OutboxStore } from './outbox';
import { createOutboxEngine, type Draft, type ExclusiveLock } from './outboxEngine';
import { MAX_AUTO_ATTEMPTS } from './postSync';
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

/** Khoá giữa các tab như Web Locks `ifAvailable`: đang có người giữ thì trả về null. */
function createTabLock(): ExclusiveLock {
  const held = new Set<string>();
  return async (name, task) => {
    if (held.has(name)) return null;
    held.add(name);
    try {
      return await task();
    } finally {
      held.delete(name);
    }
  };
}

function setup(store: OutboxStore = createMemoryOutbox(), lock: ExclusiveLock = createTabLock()) {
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
    lock,
  });
  return { engine, store, send, onSynced, setOnline: (value: boolean) => (online = value) };
}

let browser: EventTarget;
const networkIsBack = () => browser.dispatchEvent(new Event('online'));

beforeEach(() => {
  browser = new EventTarget();
  vi.stubGlobal('window', browser);
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:preview'), revokeObjectURL: vi.fn() }));
});
afterEach(() => {
  vi.useRealTimers();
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
    const { engine, store, setOnline } = setup();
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
    setOnline(false);
    await engine.start();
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

describe('outbox engine: automatic sync', () => {
  const offline = () => new UploadError('Lỗi mạng khi upload', null, 'network');

  it('sends the queued posts in order when the window goes online', async () => {
    const { engine, send, onSynced, setOnline } = setup();
    await engine.start();
    setOnline(false);
    await engine.submit(draft);
    await new Promise((resolve) => setTimeout(resolve, 5)); // createdAt khác nhau
    const second = '11111111-1111-4111-8111-111111111111';
    await engine.submit({ ...draft, clientRequestId: second });
    expect(send).not.toHaveBeenCalled();

    setOnline(true);
    networkIsBack();
    await vi.waitFor(() => expect(onSynced).toHaveBeenCalledTimes(2));
    expect(send.mock.calls.map(([options]) => options.clientRequestId)).toEqual([ID, second]);
    expect(engine.getSnapshot()).toEqual([]);
  });

  it('a burst of online events still sends each post once', async () => {
    const { engine, send, onSynced, setOnline } = setup();
    await engine.start();
    setOnline(false);
    await engine.submit(draft);
    setOnline(true);
    networkIsBack();
    networkIsBack();
    networkIsBack();
    await vi.waitFor(() => expect(onSynced).toHaveBeenCalled());
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('flushes posts left over from the previous session on startup', async () => {
    const first = setup();
    first.setOnline(false);
    await first.store.put({
      clientRequestId: ID,
      authorUid: 'uid-tu',
      username: 'tu_test',
      caption: 'Bài',
      mediaUrl: MEDIA_URL,
      status: 'pending',
      attempts: 0,
      createdAt: '2026-12-16T08:00:00.000Z',
    });
    const reopened = setup(first.store);
    await reopened.engine.start();
    expect(reopened.onSynced).toHaveBeenCalledTimes(1);
    expect(await first.store.list('uid-tu')).toEqual([]);
  });

  it('restores the image after a reload and uploads it only when the network is back', async () => {
    const before = setup();
    before.setOnline(false);
    await before.engine.start();
    await before.engine.submit(draft);

    const after = setup(before.store);
    after.setOnline(false);
    await after.engine.start();
    expect(after.engine.getSnapshot()).toMatchObject([{ status: 'pending', previewUrl: 'blob:preview' }]);
    expect(after.send).not.toHaveBeenCalled(); // chưa có mạng thì chưa xin chữ ký

    after.setOnline(true);
    networkIsBack();
    await vi.waitFor(() => expect(after.onSynced).toHaveBeenCalledTimes(1));
    const { media, mediaUrl } = after.send.mock.calls[0]![0];
    expect(mediaUrl).toBeUndefined();
    expect(media).toMatchObject({ name: 'a.png', type: 'image/png', size: 1 });
  });

  it('asks the user when the image of an old queued post is missing', async () => {
    const { engine, store, send } = setup();
    await store.put({
      clientRequestId: ID,
      authorUid: 'uid-tu',
      username: 'tu_test',
      caption: 'Bài từ bản app cũ',
      status: 'pending',
      attempts: 0,
      createdAt: '2026-12-16T08:00:00.000Z',
    });
    await engine.start();
    expect(engine.getSnapshot()).toMatchObject([{ status: 'failed', lastError: expect.stringContaining('Ảnh') }]);
    expect(send).not.toHaveBeenCalled();
  });

  it('two tabs coming online together send the post once', async () => {
    const lock = createTabLock();
    const store = createMemoryOutbox();
    const tabA = setup(store, lock);
    tabA.setOnline(false);
    await tabA.engine.start();
    await tabA.engine.submit(draft);
    const tabB = setup(store, lock);
    tabB.setOnline(false);
    await tabB.engine.start();

    tabA.setOnline(true);
    tabB.setOnline(true);
    networkIsBack(); // cả hai tab cùng nhận sự kiện
    await vi.waitFor(() => expect(tabA.onSynced.mock.calls.length + tabB.onSynced.mock.calls.length).toBe(1));
    // Tab còn lại thử gửi sau đó: thấy bài đã rời store nên chỉ dọn card, không gửi lại.
    networkIsBack();
    await vi.waitFor(() => expect([...tabA.engine.getSnapshot(), ...tabB.engine.getSnapshot()]).toEqual([]));
    expect(tabA.send.mock.calls.length + tabB.send.mock.calls.length).toBe(1);
  });

  it('cleans up a post that another tab was sending, without waiting for the next online event', async () => {
    vi.useFakeTimers();
    const store = createMemoryOutbox();
    let otherTabIsSending = true;
    const { engine, send } = setup(store, async (_name, task) => (otherTabIsSending ? null : task()));
    await engine.start();
    await expect(engine.submit(draft)).resolves.toBe('queued');

    await store.remove(ID); // tab kia gửi xong
    otherTabIsSending = false;
    await vi.advanceTimersByTimeAsync(2_000);
    expect(engine.getSnapshot()).toEqual([]);
    expect(send).not.toHaveBeenCalled();
  });

  const hang: typeof sendPost = ({ signal }) =>
    new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason));
    });
  const realPost = (over: Partial<Post> = {}): Post => ({
    _id: 'server-1',
    authorUid: 'uid-tu',
    username: 'tu_test',
    caption: 'Bài',
    mediaUrl: MEDIA_URL,
    clientRequestId: ID,
    createdAt: '2026-12-16T08:00:00.000Z',
    ...over,
  });

  it('a Pusher echo settles the post while the HTTP response is still hanging', async () => {
    const { engine, store, send } = setup();
    send.mockImplementationOnce(hang);
    await engine.start();
    const outcome = engine.submit(draft);
    await vi.waitFor(() => expect(send).toHaveBeenCalled());
    engine.settle([realPost()]);
    await expect(outcome).resolves.toBe('synced');
    expect(engine.getSnapshot()).toEqual([]);
    expect(await store.list('uid-tu')).toEqual([]);
  });

  it('a late echo clears the failure banner of a post the server did save', async () => {
    const { engine, send } = setup();
    send.mockRejectedValueOnce(new UploadError('timeout', null, 'timeout'));
    await engine.start();
    await engine.submit(draft);
    expect(engine.getSnapshot()).toMatchObject([{ status: 'failed' }]);
    engine.settle([realPost()]);
    expect(engine.getSnapshot()).toEqual([]);
  });

  it('does not settle on the same clientRequestId from another author', async () => {
    const { engine, setOnline } = setup();
    setOnline(false);
    await engine.start();
    await engine.submit(draft);
    engine.settle([realPost({ authorUid: 'uid-an' })]);
    expect(engine.getSnapshot()).toHaveLength(1);
  });

  it('does not resend on startup when the initial feed already contains the post', async () => {
    const before = setup();
    before.setOnline(false);
    await before.engine.start();
    await before.engine.submit(draft);
    const after = setup(before.store);
    after.engine.settle([realPost()]); // feed về trước khi đọc xong IndexedDB
    await after.engine.start();
    expect(after.send).not.toHaveBeenCalled();
    expect(after.engine.getSnapshot()).toEqual([]);
  });

  it('retries with a growing delay while the network keeps failing, then stops and asks the user', async () => {
    vi.useFakeTimers();
    const { engine, send } = setup();
    send.mockImplementation(async () => Promise.reject(offline()));
    await engine.start();
    await expect(engine.submit(draft)).resolves.toBe('queued');
    expect(send).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1_999);
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(4_000);
    expect(send).toHaveBeenCalledTimes(3);

    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(send).toHaveBeenCalledTimes(MAX_AUTO_ATTEMPTS);
    expect(engine.getSnapshot()).toMatchObject([{ status: 'failed' }]);
  });

  it('stopping (sign-out) aborts the request, keeps the post queued and ignores later online events', async () => {
    const { engine, store, send } = setup();
    send.mockImplementation(
      ({ signal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason));
        }),
    );
    await engine.start();
    const outcome = engine.submit(draft);
    await vi.waitFor(() => expect(send).toHaveBeenCalled());
    engine.stop();
    await expect(outcome).resolves.toBe('queued');
    expect(await store.list('uid-tu')).toMatchObject([{ status: 'pending' }]);
    networkIsBack();
    expect(send).toHaveBeenCalledTimes(1);
  });
});
