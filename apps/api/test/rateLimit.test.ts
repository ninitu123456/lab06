import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { retryAfterMs, type RateLimiter } from '../src/lib/rateLimiter.js';
import { createAuthGuard } from '../src/middleware/auth.js';

const appWith = (signLimiter: RateLimiter) =>
  createApp({
    authGuard: createAuthGuard(async (token) => {
      if (token !== 'valid-token') throw new Error('invalid');
      return { uid: 'uid-1' };
    }),
    resolveUsername: async () => 'tu_test',
    publishInserted: async () => {},
    publishStoryInserted: async () => {},
    verifyUploadedImage: async () => {},
    signLimiter,
  });

const sign = (app: ReturnType<typeof appWith>, token = 'valid-token') =>
  request(app)
    .post('/api/v2/media/sign')
    .set('Authorization', `Bearer ${token}`)
    .send({ mimeType: 'image/png', size: 1000 });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('rate limit on POST /api/v2/media/sign', () => {
  it('429 with Retry-After in whole seconds, and no signature', async () => {
    const res = await sign(appWith({ consume: async () => ({ allowed: false, retryAfterMs: 2_100 }) }));
    expect(res.status).toBe(429);
    expect(res.headers['retry-after']).toBe('3');
    expect(res.body).not.toHaveProperty('signature');
  });

  it('counts per signed-in user and never counts a request without a valid token', async () => {
    const consume = vi.fn<RateLimiter['consume']>(async () => ({ allowed: true }));
    const app = appWith({ consume });
    expect((await sign(app, 'forged')).status).toBe(401);
    expect(consume).not.toHaveBeenCalled();
    expect((await sign(app)).status).toBe(200);
    expect(consume).toHaveBeenCalledWith('uid-1');
  });

  it('still signs, and logs, when Redis is unavailable', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await sign(appWith({ consume: async () => Promise.reject(new Error('redis down')) }));
    expect(res.status).toBe(200);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('rate limit skipped'), 'redis down');
  });
});

describe('retryAfterMs', () => {
  const rule = { name: 't', limit: 10, windowMs: 60_000 };
  it.each([
    // elapsed, current, previous, expected
    ['previous window still weighs too much', 0, 0, 10, 6_000],
    ['current window is full', 30_000, 10, 0, 36_000],
    ['never below 1 ms', 59_999, 0, 10, 1],
  ])('%s', (_name, elapsed, current, previous, expected) => {
    expect(retryAfterMs(rule, elapsed, current, previous)).toBe(expected);
  });
});
