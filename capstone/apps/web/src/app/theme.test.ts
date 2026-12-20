import { describe, expect, it } from 'vitest';
import { readStoredTheme, resolveInitialTheme, storeTheme, THEME_STORAGE_KEY } from './theme';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    data,
  };
}

const throwingStorage = {
  getItem: (): string | null => {
    throw new Error('SecurityError');
  },
  setItem: (): void => {
    throw new Error('QuotaExceededError');
  },
};

describe('resolveInitialTheme', () => {
  it('prefers the stored choice over the OS setting', () => {
    expect(resolveInitialTheme('light', true)).toBe('light');
    expect(resolveInitialTheme('dark', false)).toBe('dark');
  });

  it('falls back to the OS setting when nothing is stored', () => {
    expect(resolveInitialTheme(null, true)).toBe('dark');
    expect(resolveInitialTheme(null, false)).toBe('light');
  });
});

describe('readStoredTheme / storeTheme', () => {
  it('round-trips a valid theme', () => {
    const storage = memoryStorage();
    storeTheme(storage, 'dark');
    expect(storage.data.get(THEME_STORAGE_KEY)).toBe('dark');
    expect(readStoredTheme(storage)).toBe('dark');
  });

  it('ignores garbage values', () => {
    expect(readStoredTheme(memoryStorage({ [THEME_STORAGE_KEY]: 'purple' }))).toBeNull();
  });

  it('never throws when storage is blocked', () => {
    expect(readStoredTheme(throwingStorage)).toBeNull();
    expect(() => storeTheme(throwingStorage, 'dark')).not.toThrow();
    expect(readStoredTheme(undefined)).toBeNull();
  });
});