import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createRedisRateLimiter } from '../../src/lib/rateLimiter.js';
import { createRedis } from '../../src/lib/redis.js';

const redis = createRedis(process.env.REDIS_URL!);
const rule = { name: 'itest', limit: 10, windowMs: 60_000 };
const WINDOW_START = 1_800_000_000_000; // chia hết cho 60 000

/** Đồng hồ do test điều khiển: kiểm tra cả phút trôi qua mà không phải chờ. */
function setup() {
  const clock = { time: WINDOW_START };
  const limiter = createRedisRateLimiter(redis, rule, () => clock.time);
  const id = randomUUID();
  const burst = async (count: number) => {
    const results = await Promise.all(Array.from({ length: count }, () => limiter.consume(id)));
    return results.filter((result) => result.allowed).length;
  };
  return { clock, limiter, id, burst };
}

beforeAll(async () => {
  await redis.connect();
});
afterEach(() => {
  vi.restoreAllMocks();
});
afterAll(async () => {
  const keys = await redis.keys('rl:itest:*');
  if (keys.length > 0) await redis.del(keys);
  await redis.close();
});

describe('sliding window in real Redis', () => {
  it('lets exactly `limit` of 100 simultaneous requests through', async () => {
    const { burst } = setup();
    expect(await burst(100)).toBe(rule.limit);
  });

  it('does not allow a double burst across the window boundary', async () => {
    const { clock, burst } = setup();
    clock.time = WINDOW_START + 59_000;
    expect(await burst(20)).toBe(10);
    clock.time = WINDOW_START + 61_000; // cửa sổ cố định sẽ cho thêm 10 lượt ở đây
    expect(await burst(20)).toBe(0);
    clock.time = WINDOW_START + 90_000; // nửa cửa sổ: một nửa lượt cũ đã phai
    expect(await burst(20)).toBe(5);
  });

  it('Retry-After is exact: one ms early is refused, on time is accepted', async () => {
    const { clock, limiter, id, burst } = setup();
    clock.time = WINDOW_START + 20_000;
    await burst(10);
    const refused = await limiter.consume(id);
    if (refused.allowed) throw new Error('expected a refusal');
    const refusedAt = clock.time;
    clock.time = refusedAt + refused.retryAfterMs - 1;
    expect((await limiter.consume(id)).allowed).toBe(false);
    clock.time = refusedAt + refused.retryAfterMs;
    expect((await limiter.consume(id)).allowed).toBe(true);
  });

  it('counts each user separately and lets Redis delete old counters', async () => {
    const first = setup();
    const second = setup();
    await first.burst(11);
    expect(await second.burst(1)).toBe(1);
    const ttl = await redis.pTTL(`rl:itest:{${first.id}}:${WINDOW_START / rule.windowMs}`);
    expect(ttl).toBeGreaterThan(0);
    expect(ttl).toBeLessThanOrEqual(rule.windowMs * 2);
  });

  it('fails fast when Redis cannot be reached, so the request is not held up', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const offline = createRedis('redis://127.0.0.1:1');
    void offline.connect().catch(() => {});
    const started = performance.now();
    await expect(createRedisRateLimiter(offline, rule).consume('x')).rejects.toThrow();
    expect(performance.now() - started).toBeLessThan(1_000);
    offline.destroy();
  });
});
