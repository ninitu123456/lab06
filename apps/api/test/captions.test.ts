import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import type { LanguageModel } from 'ai';
import { convertArrayToReadableStream, MockLanguageModelV4 } from 'ai/test';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { createApp } from '../src/app.js';
import { createCaptionStreamer, type StreamCaption } from '../src/lib/captionModel.js';
import type { RateLimiter } from '../src/lib/rateLimiter.js';
import { createAuthGuard } from '../src/middleware/auth.js';

const DRAFT = 'trận chung kết, khán đài B, ảnh chụp lúc mở cổng';
const servers: Server[] = [];
let log: MockInstance;

beforeEach(() => {
  log = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  log.mockRestore();
  for (const server of servers.splice(0)) {
    server.close();
    server.closeAllConnections();
  }
});

const ALLOW: RateLimiter = { consume: async () => ({ allowed: true }) };

const appWith = (stream?: StreamCaption, limiter: RateLimiter = ALLOW) =>
  createApp({
    authGuard: createAuthGuard(async (token) => {
      if (token !== 'valid-token') throw new Error('invalid');
      return { uid: 'uid-1' };
    }),
    resolveUsername: async () => 'tu_test',
    publishInserted: async () => {},
    publishStoryInserted: async () => {},
    verifyUploadedImage: async () => {},
    captionAssistant: stream && { stream, limiter },
  });

const suggest = (app: ReturnType<typeof appWith>, body: object = { draft: DRAFT }, token = 'valid-token') =>
  request(app).post('/api/v2/captions/suggest').set('Authorization', `Bearer ${token}`).send(body);

async function listen(handler: Parameters<typeof createServer>[1]): Promise<string> {
  const server = createServer(handler);
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

/** Gọi qua HTTP thật để nhìn thấy từng đoạn tới nơi, và để ngắt kết nối giữa chừng. */
const fetchSuggestion = async (app: ReturnType<typeof appWith>, signal?: AbortSignal) =>
  fetch(`${await listen(app)}/api/v2/captions/suggest`, {
    method: 'POST',
    headers: { Authorization: 'Bearer valid-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({ draft: DRAFT }),
    signal,
  });

const USAGE = {
  inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};

type StreamPart = { type: 'text-delta'; id: string; delta: string } | { type: 'error'; error: unknown };
const textDeltas = (...texts: string[]): StreamPart[] => texts.map((delta) => ({ type: 'text-delta', id: '1', delta }));

const modelReplying = (...parts: StreamPart[]) =>
  new MockLanguageModelV4({
    doStream: async () => ({
      stream: convertArrayToReadableStream([
        { type: 'stream-start', warnings: [] },
        { type: 'text-start', id: '1' },
        ...parts,
        { type: 'text-end', id: '1' },
        { type: 'finish', usage: USAGE, finishReason: { unified: 'stop', raw: 'STOP' } },
      ]),
    }),
  });

describe('POST /api/v2/captions/suggest', () => {
  it('streams the text of the model, uncached', async () => {
    const res = await suggest(appWith(createCaptionStreamer(modelReplying(...textDeltas('Khán đài B ', 'lúc mở cổng.')))));
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('text/plain; charset=utf-8');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.text).toBe('Khán đài B lúc mở cổng.');
  });

  it('sends each piece as soon as the model writes it, not all at the end', async () => {
    let finish = () => {};
    const gate = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const res = await fetchSuggestion(
      appWith(async function* () {
        yield 'đoạn 1';
        await gate;
        yield ' đoạn 2';
      }),
    );
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    expect((await reader.read()).value).toBe('đoạn 1'); // model vẫn đang viết
    finish();
    expect((await reader.read()).value).toBe(' đoạn 2');
    expect((await reader.read()).done).toBe(true);
  });

  it('401 without a valid token, before the limiter and the model', async () => {
    const stream = vi.fn<StreamCaption>();
    const consume = vi.fn(ALLOW.consume);
    expect((await suggest(appWith(stream, { consume }), undefined, 'forged')).status).toBe(401);
    expect(consume).not.toHaveBeenCalled();
    expect(stream).not.toHaveBeenCalled();
  });

  it.each([{}, { draft: '   ngắn   ' }, { draft: 'x'.repeat(501) }, { draft: 42 }])('400 for %j', async (body) => {
    const stream = vi.fn<StreamCaption>();
    expect((await suggest(appWith(stream), body)).status).toBe(400);
    expect(stream).not.toHaveBeenCalled();
  });

  it('429 above the limit, without calling the model', async () => {
    const stream = vi.fn<StreamCaption>();
    const res = await suggest(appWith(stream, { consume: async () => ({ allowed: false, retryAfterMs: 5_000 }) }));
    expect(res.status).toBe(429);
    expect(res.headers['retry-after']).toBe('5');
    expect(stream).not.toHaveBeenCalled();
  });

  it('503 when Redis is down: every call costs money, so it does not run without a limit', async () => {
    const stream = vi.fn<StreamCaption>();
    const res = await suggest(appWith(stream, { consume: () => Promise.reject(new Error('redis down')) }));
    expect(res.status).toBe(503);
    expect(stream).not.toHaveBeenCalled();
  });

  it('503 when the API key is not configured, and still 401 for strangers', async () => {
    const app = appWith();
    expect((await suggest(app)).body).toEqual({ error: 'Caption suggestions are not configured' });
    expect((await suggest(app)).status).toBe(503);
    expect((await suggest(app, undefined, 'forged')).status).toBe(401);
  });

  it.each([
    ['fails before the first word', modelReplying({ type: 'error', error: new Error('quota: hidden detail') })],
    ['writes nothing', modelReplying()],
  ])('502 without details when the model %s', async (_name, model) => {
    const res = await suggest(appWith(createCaptionStreamer(model)));
    expect(res.status).toBe(502);
    expect(res.body).toEqual({ error: 'The AI service did not answer, try again' });
  });

  it('cuts the connection when the model fails halfway, so half a sentence never looks complete', async () => {
    const model = modelReplying(...textDeltas('Khán đài B '), { type: 'error', error: new Error('overloaded') });
    const res = await fetchSuggestion(appWith(createCaptionStreamer(model)));
    expect(res.status).toBe(200);
    await expect(res.text()).rejects.toThrow();
    await vi.waitFor(() => expect(log).toHaveBeenCalledWith('[api] caption stream interrupted:', 'overloaded'));
  });

  it('stops the model when the client disconnects', async () => {
    let modelSignal: AbortSignal | undefined;
    const controller = new AbortController();
    const res = await fetchSuggestion(
      appWith(async function* (_draft, signal) {
        modelSignal = signal;
        yield 'đoạn 1';
        await new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason as Error));
        });
      }),
      controller.signal,
    );
    await res.body!.getReader().read();
    expect(modelSignal?.aborted).toBe(false);
    controller.abort();
    await vi.waitFor(() => expect(modelSignal?.aborted).toBe(true));
    expect(log).not.toHaveBeenCalled(); // người dùng bấm Dừng không phải là lỗi
  });
});

/** Provider Google thật của AI SDK, gọi tới một server giả ở máy. Chưa từng gọi tới Gemini thật trong test. */
describe('request sent to Gemini', () => {
  it('carries the limits and keeps the draft apart from the instructions', async () => {
    let received: { url?: string; key?: string | string[]; body?: Record<string, unknown> } = {};
    const baseURL = await listen((req, res) => {
      let raw = '';
      req.on('data', (chunk) => (raw += chunk));
      req.on('end', () => {
        received = { url: req.url, key: req.headers['x-goog-api-key'], body: JSON.parse(raw) as Record<string, unknown> };
        res.writeHead(200, { 'Content-Type': 'text/event-stream' });
        for (const text of ['Khán đài B ', 'lúc mở cổng.']) {
          res.write(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text }], role: 'model' } }] })}\n\n`);
        }
        res.end(`data: ${JSON.stringify({ candidates: [{ content: { parts: [] }, finishReason: 'STOP' }] })}\n\n`);
      });
    });
    const model: LanguageModel = createGoogleGenerativeAI({ apiKey: 'test-placeholder', baseURL })('gemini-3.8-flash');
    let text = '';
    for await (const piece of createCaptionStreamer(model)(DRAFT, new AbortController().signal)) text += piece;

    expect(text).toBe('Khán đài B lúc mở cổng.');
    expect(received.url).toBe('/models/gemini-3.8-flash:streamGenerateContent?alt=sse');
    expect(received.key).toBe('test-placeholder');
    expect(received.body).toMatchObject({
      contents: [{ role: 'user', parts: [{ text: DRAFT }] }],
      generationConfig: { maxOutputTokens: 2_048, thinkingConfig: { thinkingLevel: 'low' } },
    });
    expect(JSON.stringify(received.body!.systemInstruction)).not.toContain(DRAFT);
  });
});
