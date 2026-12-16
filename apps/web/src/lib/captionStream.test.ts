import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CaptionDraftSchema, IDLE_TIMEOUT_MS, streamCaption } from './captionStream';

const signal = () => new AbortController().signal;

/** Response thật với thân là stream; `push` gửi từng đoạn byte. */
function mockStream() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start: (c) => void (controller = c) });
  const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
    init.signal?.addEventListener('abort', () => controller.error(init.signal?.reason));
    return new Response(body);
  });
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, controller };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('streamCaption', () => {
  it('hands over each piece as it arrives, even when a Vietnamese letter is cut in two', async () => {
    const { fetchMock, controller } = mockStream();
    const pieces: string[] = [];
    const done = streamCaption('bản nháp', 'token-1', (piece) => pieces.push(piece), signal());
    const bytes = new TextEncoder().encode('Khán đài');
    const cut = new TextEncoder().encode('Kh').length + 1; // giữa hai byte của "á"
    controller.enqueue(bytes.slice(0, cut));
    await vi.waitFor(() => expect(pieces).toEqual(['Kh']));
    controller.enqueue(bytes.slice(cut));
    controller.close();
    await done;
    expect(pieces.join('')).toBe('Khán đài');
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({
      headers: { Authorization: 'Bearer token-1' },
      body: JSON.stringify({ draft: 'bản nháp' }),
    });
  });

  it.each([
    [429, { 'Retry-After': '12' }, 'sau 12 giây'],
    [503, undefined, 'đang tắt'],
    [502, undefined, 'Hãy thử lại'],
    [401, undefined, 'Hãy thử lại'],
  ])('explains HTTP %i', async (status, headers, message) => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'x' }, { status, headers })));
    await expect(streamCaption('bản nháp', 't', () => {}, signal())).rejects.toMatchObject({
      status,
      message: expect.stringContaining(message),
    });
  });

  it('fails, rather than ending normally, when the connection breaks halfway', async () => {
    const { controller } = mockStream();
    const done = streamCaption('bản nháp', 't', () => {}, signal());
    const failure = expect(done).rejects.toMatchObject({ kind: 'network' });
    controller.enqueue(new TextEncoder().encode('Khán'));
    controller.error(new TypeError('network error'));
    await failure;
  });

  it('gives up when no text arrives for a while, but not while text keeps coming', async () => {
    const { controller } = mockStream();
    const onPiece = vi.fn();
    const failure = expect(streamCaption('bản nháp', 't', onPiece, signal())).rejects.toMatchObject({ kind: 'timeout' });
    for (let step = 1; step <= 3; step += 1) {
      await vi.advanceTimersByTimeAsync(IDLE_TIMEOUT_MS - 1_000);
      controller.enqueue(new TextEncoder().encode('a'));
      await vi.waitFor(() => expect(onPiece).toHaveBeenCalledTimes(step));
    }
    await vi.advanceTimersByTimeAsync(IDLE_TIMEOUT_MS);
    await failure;
  });
});

describe('CaptionDraftSchema', () => {
  it('needs enough text to rewrite', () => {
    expect(CaptionDraftSchema.safeParse('  ngắn quá ').success).toBe(false);
    expect(CaptionDraftSchema.safeParse('trận chung kết, khán đài B').success).toBe(true);
  });
});
