import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createAuthGuard } from '../src/middleware/auth.js';
import { createInMemoryPostRepository } from '../src/repositories/postRepository.js';

const postRepo = createInMemoryPostRepository();
const app = createApp({
  authGuard: createAuthGuard(async (token) => {
    if (token !== 'valid-token') throw new Error('invalid');
    return { uid: 'uid-1' };
  }),
  resolveUsername: async () => 'tu_test',
  publishInserted: async () => {},
  publishStoryInserted: async () => {},
  verifyUploadedImage: async () => {},
  postRepo,
});
const auth = { Authorization: 'Bearer valid-token' };

function expectSecurityHeaders(headers: Record<string, string>) {
  expect(headers['content-security-policy']).toBe(
    "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  );
  expect(headers['strict-transport-security']).toBe('max-age=63072000; includeSubDomains; preload');
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['x-frame-options']).toBe('DENY');
  expect(headers['referrer-policy']).toBe('no-referrer');
  expect(headers['cross-origin-resource-policy']).toBe('same-origin');
  expect(headers['x-powered-by']).toBeUndefined();
}

describe('security headers', () => {
  it.each([
    ['200', 200, () => request(app).get('/api/health')],
    ['401', 401, () => request(app).post('/api/v2/media/sign').send({})],
    ['400 from Zod', 400, () => request(app).post('/api/v2/media/sign').set(auth).send({})],
    // Trang 404 mặc định của Express thay CSP của app bằng CSP của nó, mất frame-ancestors.
    ['404', 404, () => request(app).get('/does-not-exist')],
  ])('are complete on a %s response', async (_name, status, send) => {
    const res = await send();
    expect(res.status).toBe(status);
    expect(res.type).toBe('application/json');
    expectSecurityHeaders(res.headers);
  });

  it('are complete on a 500 response, which does not leak the error', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(postRepo, 'listLatest').mockRejectedValueOnce(new Error('connection string: hidden'));
    const res = await request(app).get('/api/v2/posts');
    log.mockRestore();
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'Internal Server Error' });
    expectSecurityHeaders(res.headers);
  });
});

describe('unreadable request bodies are the caller’s fault, not a server error', () => {
  it('400 for malformed JSON', async () => {
    const res = await request(app)
      .post('/api/v2/media/sign')
      .set({ ...auth, 'Content-Type': 'application/json' })
      .send('{"mimeType":');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Malformed JSON body' });
  });

  it('413 for a JSON body above the limit', async () => {
    const res = await request(app).post('/api/v2/media/sign').set(auth).send({ filler: 'x'.repeat(11_000) });
    expect(res.status).toBe(413);
    expect(res.body).toEqual({ error: 'Request body is too large' });
  });
});
