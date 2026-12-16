import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const loadEnv = async () => (await import('../src/env.js')).env;

beforeEach(() => {
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe('optional data stores in env', () => {
  it.each(['DATABASE_URL', 'REDIS_URL'] as const)('treats an empty %s as "not configured"', async (key) => {
    vi.stubEnv(key, '');
    expect((await loadEnv())[key]).toBeUndefined();
  });

  it('accepts PostgreSQL and Redis URLs', async () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://127.0.0.1:5432/lab06');
    vi.stubEnv('REDIS_URL', 'redis://127.0.0.1:6379');
    expect(await loadEnv()).toMatchObject({
      DATABASE_URL: 'postgresql://127.0.0.1:5432/lab06',
      REDIS_URL: 'redis://127.0.0.1:6379',
    });
  });

  it('names the variable, but not its value, when the scheme is wrong', async () => {
    vi.stubEnv('DATABASE_URL', 'mysql://someone:hidden-value@127.0.0.1/lab06');
    const error = await loadEnv().catch((reason: Error) => reason);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain('DATABASE_URL');
    expect((error as Error).message).not.toContain('hidden-value');
  });
});

describe('WEB_ORIGIN', () => {
  it('reads a comma-separated list', async () => {
    vi.stubEnv('WEB_ORIGIN', 'http://localhost:5173, https://feed.example.com');
    expect((await loadEnv()).WEB_ORIGIN).toEqual(['http://localhost:5173', 'https://feed.example.com']);
  });

  it.each(['*', 'https://feed.example.com/', 'https://feed.example.com/app', 'feed.example.com', 'http://a.example,', ''])(
    'rejects %j, which a browser would never send as an Origin',
    async (value) => {
      vi.stubEnv('WEB_ORIGIN', value);
      await expect(loadEnv()).rejects.toThrow('WEB_ORIGIN');
    },
  );
});
