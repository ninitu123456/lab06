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
