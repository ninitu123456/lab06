/**
 * Log bằng chứng của Bonus A4 (`npm run evidence -- a4`): request thật qua HTTP tới app Express.
 * Giả: token Firebase, câu trả lời của Cloudinary, model AI.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createImageVerifier, createPublicIdParser, type StoredImage } from '../src/lib/uploadedImage.js';
import { createAuthGuard } from '../src/middleware/auth.js';
import { createInMemoryPostRepository } from '../src/repositories/postRepository.js';
import { createInMemoryStoryRepository } from '../src/repositories/storyRepository.js';

const OUT = path.resolve(process.cwd(), '../../docs/evidence/bonus-a4-hardening');
const WEB = 'http://localhost:5173';
const CDN = 'https://res.cloudinary.com/test-cloud/image/upload/v1/evidence-feed';
const STORED: Record<string, StoredImage> = {
  'evidence-feed/real': { resource_type: 'image', format: 'jpg', bytes: 240_000 },
  'evidence-feed/vector': { resource_type: 'image', format: 'svg', bytes: 4_000 },
  'evidence-feed/huge': { resource_type: 'image', format: 'png', bytes: 9_000_000 },
};

let server: Server;
let base = '';
let captionCalls = 0;

beforeAll(async () => {
  mkdirSync(OUT, { recursive: true });
  const app = createApp({
    allowedOrigins: [WEB],
    authGuard: createAuthGuard(async (token) => {
      if (token !== 'valid') throw new Error('invalid');
      return { uid: 'uid-1', name: 'tu_test' };
    }),
    resolveUsername: async () => 'tu_test',
    publishInserted: async () => {},
    publishStoryInserted: async () => {},
    verifyUploadedImage: createImageVerifier(
      createPublicIdParser('test-cloud', 'evidence-feed'),
      async (id) => STORED[id] ?? null,
    ),
    captionAssistant: {
      stream: async function* () {
        for (const piece of ['Khán đài B ', 'lúc mở cổng ', 'trước trận chung kết.']) {
          await new Promise((resolve) => setTimeout(resolve, 150));
          yield piece;
        }
      },
      limiter: {
        consume: async () => ((captionCalls += 1) > 1 ? { allowed: false, retryAfterMs: 42_000 } : { allowed: true }),
      },
    },
    postRepo: createInMemoryPostRepository(),
    storyRepo: createInMemoryStoryRepository(),
  });
  server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.close();
  server.closeAllConnections();
});

const auth = { Authorization: 'Bearer valid' };
const json = { 'Content-Type': 'application/json' };
const pick = (res: Response, names: string[]) =>
  names.map((name) => `  ${name}: ${res.headers.get(name) ?? '(none)'}`).join('\n');

it('security headers', async () => {
  const names = [
    'content-security-policy',
    'strict-transport-security',
    'x-content-type-options',
    'x-frame-options',
    'referrer-policy',
    'cross-origin-resource-policy',
    'x-powered-by',
  ];
  const blocks: string[] = [];
  for (const [label, url, init] of [
    ['GET /api/v2/posts', '/api/v2/posts', {}],
    ['GET /does-not-exist', '/does-not-exist', {}],
    ['POST /api/v2/media/sign without a token', '/api/v2/media/sign', { method: 'POST' }],
    ['POST /api/v2/media/sign with broken JSON', '/api/v2/media/sign', { method: 'POST', headers: { ...auth, ...json }, body: '{' }],
  ] as const) {
    const res = await fetch(base + url, init);
    expect(res.headers.get('strict-transport-security')).toContain('preload');
    blocks.push(`${label} -> ${res.status}\n${pick(res, names)}`);
  }
  writeFileSync(path.join(OUT, 'headers.txt'), `${blocks.join('\n\n')}\n`);
});

it('CORS', async () => {
  const names = ['access-control-allow-origin', 'access-control-allow-methods', 'access-control-allow-headers', 'vary'];
  const blocks: string[] = [`Allowlist: ${WEB}`];
  for (const origin of [WEB, 'https://evil.example', 'http://localhost:5173.evil.example', 'null']) {
    const preflight = await fetch(`${base}/api/v2/posts`, {
      method: 'OPTIONS',
      headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization' },
    });
    const get = await fetch(`${base}/api/v2/posts`, { headers: { Origin: origin } });
    expect([preflight.status, get.status]).toEqual(origin === WEB ? [204, 200] : [403, 403]);
    blocks.push(
      `Origin: ${origin}\nOPTIONS /api/v2/posts -> ${preflight.status}\n${pick(preflight, names)}\nGET /api/v2/posts -> ${get.status}\n${pick(get, names.slice(0, 1))}`,
    );
  }
  writeFileSync(path.join(OUT, 'cors.txt'), `${blocks.join('\n\n')}\n`);
});

it('magic bytes', async () => {
  const lines: string[] = ['POST /api/v2/media/avatar: the declared type is image/jpeg every time', ''];
  for (const [label, bytes] of [
    ['anh.jpg, really a Windows executable', [0x4d, 0x5a, 0x90, 0x00]],
    ['anh.jpg, really a ZIP archive', [0x50, 0x4b, 0x03, 0x04]],
    ['anh.jpg, really an SVG', [...Buffer.from('<svg onload="alert(1)">')]],
    ['anh.jpg, really a PNG', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  ] as const) {
    const form = new FormData();
    form.append('avatar', new File([Uint8Array.from(bytes)], 'anh.jpg', { type: 'image/jpeg' }));
    const res = await fetch(`${base}/api/v2/media/avatar`, { method: 'POST', headers: auth, body: form });
    expect(res.status).toBe(400);
    const hex = Buffer.from(bytes.slice(0, 8)).toString('hex').replace(/../g, '$& ').trim().toUpperCase();
    lines.push(`${label}`, `  first bytes: ${hex}`, `  -> ${res.status} ${await res.text()}`);
  }
  lines.push('', 'POST /api/v2/posts and /stories: the API asks Cloudinary what the file really is', '');
  for (const kind of ['posts', 'stories']) {
    for (const [file, expected] of [
      ['real.jpg', 201],
      ['vector.jpg', 400],
      ['huge.png', 400],
      ['missing.jpg', 400],
    ] as const) {
      const res = await fetch(`${base}/api/v2/${kind}`, {
        method: 'POST',
        headers: { ...auth, ...json },
        body: JSON.stringify({ caption: 'Bằng chứng', mediaUrl: `${CDN}/${file}` }),
      });
      expect(res.status).toBe(expected);
      const stored = STORED[`evidence-feed/${file.split('.')[0]}`];
      const body = (await res.json()) as { error?: string };
      lines.push(`${kind}: ${file}, Cloudinary says ${stored ? `${stored.format}, ${stored.bytes} bytes` : 'not found'} -> ${res.status} ${body.error ?? 'saved'}`);
    }
  }
  writeFileSync(path.join(OUT, 'magic-bytes.txt'), `${lines.join('\n')}\n`);
});

it('caption stream', async () => {
  const lines = ['POST /api/v2/captions/suggest, with a fake model that writes one piece every 150 ms', ''];
  const ask = (headers: Record<string, string>, draft: string) =>
    fetch(`${base}/api/v2/captions/suggest`, { method: 'POST', headers: { ...json, ...headers }, body: JSON.stringify({ draft }) });

  const startedAt = performance.now();
  const ok = await ask(auth, 'trận chung kết, khán đài B');
  lines.push(`valid token -> ${ok.status} ${ok.headers.get('content-type')}`);
  let pieces = 0;
  for await (const piece of ok.body!.pipeThrough(new TextDecoderStream())) {
    pieces += 1;
    lines.push(`  +${Math.round(performance.now() - startedAt)} ms ${JSON.stringify(piece)}`);
  }
  expect(pieces).toBe(3);

  const limited = await ask(auth, 'trận chung kết, khán đài B');
  lines.push(`second request within the limit window -> ${limited.status}, Retry-After: ${limited.headers.get('retry-after')}`);
  const stranger = await ask({}, 'trận chung kết, khán đài B');
  lines.push(`no token -> ${stranger.status}`);
  expect([limited.status, stranger.status]).toEqual([429, 401]);
  writeFileSync(path.join(OUT, 'caption-stream.txt'), `${lines.join('\n')}\n`);
});
