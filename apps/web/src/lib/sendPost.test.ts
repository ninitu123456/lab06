import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UploadError } from './mediaUpload';
import { SAVE_TIMEOUT_MS, SIGN_TIMEOUT_MS, sendPost, type SendPostOptions } from './sendPost';

const MEDIA_URL = 'https://res.cloudinary.com/demo/image/upload/v1/evidence-feed/a.png';
const ID = '7d444840-9dc0-41d4-a716-446655440000';
const post = {
  _id: 'p1',
  authorUid: 'uid-tu',
  username: 'tu_test',
  caption: 'Bài',
  mediaUrl: MEDIA_URL,
  clientRequestId: ID,
  createdAt: '2026-12-16T08:00:00.000Z',
};

const options = (over: Partial<SendPostOptions> = {}): SendPostOptions => ({
  clientRequestId: ID,
  caption: 'Bài',
  media: new File(['x'], 'a.png', { type: 'image/png' }),
  mediaUrl: MEDIA_URL,
  getIdToken: async () => 'token',
  signal: new AbortController().signal,
  ...over,
});

/** fetch treo như kết nối TCP bị rớt: chỉ kết thúc khi signal bị abort. */
const hangingFetch = () =>
  vi.fn(
    (_url: string, init: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      }),
  );

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('sendPost', () => {
  it('skips signing and uploading when the image is already on the CDN', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(post), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(sendPost(options())).resolves.toEqual(post);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(url).toBe('/api/v2/posts');
    expect(JSON.parse(init.body as string)).toEqual({ caption: 'Bài', mediaUrl: MEDIA_URL, clientRequestId: ID });
  });

  it('ends a hanging save with a timeout error and aborts the request', async () => {
    const fetchMock = hangingFetch();
    vi.stubGlobal('fetch', fetchMock);
    const result = expect(sendPost(options())).rejects.toMatchObject({ name: 'UploadError', kind: 'timeout' });
    await vi.advanceTimersByTimeAsync(SAVE_TIMEOUT_MS);
    await result;
    expect((fetchMock.mock.calls[0]![1].signal as AbortSignal).aborted).toBe(true);
  });

  it('also times out when the token never arrives (a step that ignores AbortSignal)', async () => {
    vi.stubGlobal('fetch', hangingFetch());
    const result = expect(
      sendPost(options({ mediaUrl: undefined, getIdToken: () => new Promise(() => {}) })),
    ).rejects.toMatchObject({ kind: 'timeout' });
    await vi.advanceTimersByTimeAsync(SIGN_TIMEOUT_MS);
    await result;
  });

  it('stops immediately when the user cancels, without waiting for the timeout', async () => {
    vi.stubGlobal('fetch', hangingFetch());
    const controller = new AbortController();
    const result = expect(sendPost(options({ signal: controller.signal }))).rejects.toMatchObject({
      kind: 'aborted',
    });
    await vi.advanceTimersByTimeAsync(10);
    controller.abort(new UploadError('Đã huỷ đăng bài', null, 'aborted'));
    await result;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('reports HTTP 500 with its status', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })));
    await expect(sendPost(options())).rejects.toMatchObject({ kind: 'http', status: 500 });
  });
});
