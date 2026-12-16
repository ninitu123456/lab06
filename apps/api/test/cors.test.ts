import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createAuthGuard } from '../src/middleware/auth.js';
import { createInMemoryPostRepository } from '../src/repositories/postRepository.js';

const WEB = 'http://localhost:5173';
const verifyToken = vi.fn(async () => ({ uid: 'uid-1' }));

const app = createApp({
  allowedOrigins: [WEB, 'https://feed.example.com'],
  authGuard: createAuthGuard(verifyToken),
  resolveUsername: async () => 'tu_test',
  publishInserted: async () => {},
  publishStoryInserted: async () => {},
  verifyUploadedImage: async () => {},
  postRepo: createInMemoryPostRepository(),
});

const preflight = (origin: string) =>
  request(app)
    .options('/api/v2/posts')
    .set({ Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type' });

describe('CORS allowlist', () => {
  it.each([WEB, 'https://feed.example.com'])('answers the preflight of %s without touching the route', async (origin) => {
    const res = await preflight(origin);
    expect(res.status).toBe(204);
    expect(res.headers).toMatchObject({
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'GET, POST',
      'access-control-allow-headers': 'Authorization, Content-Type',
      'access-control-max-age': '600',
      vary: 'Origin, Access-Control-Request-Method, Access-Control-Request-Headers',
    });
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
    expect(verifyToken).not.toHaveBeenCalled();
  });

  it('lets an allowed origin read the response and the headers the web app needs', async () => {
    const res = await request(app).get('/api/v2/posts').set('Origin', WEB);
    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe(WEB);
    expect(res.headers['access-control-expose-headers']).toBe('Retry-After, Idempotent-Replayed');
  });

  it.each([
    ['an unknown site', 'https://evil.example'],
    ['a look-alike domain', 'https://feed.example.com.evil.example'],
    ['another port', 'http://localhost:9999'],
    ['plain HTTP instead of HTTPS', 'http://feed.example.com'],
    ['a sandboxed frame', 'null'],
  ])('refuses %s, for both the preflight and the request', async (_name, origin) => {
    const refusals = [
      await preflight(origin),
      await request(app).post('/api/v2/posts').set({ Origin: origin, Authorization: 'Bearer x' }).send({}),
    ];
    for (const res of refusals) {
      expect(res.status).toBe(403);
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
      expect(res.headers.vary).toContain('Origin');
      expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    }
    expect(verifyToken).not.toHaveBeenCalled();
  });

  it('still serves clients that send no Origin, such as a health check', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
    expect(res.headers.vary).toBe('Origin');
  });
});
