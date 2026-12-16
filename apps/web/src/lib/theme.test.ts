import { describe, expect, it } from 'vitest';
import { nextChoice, toTheme } from './theme';

describe('theme choice', () => {
  it('stores a choice only when it differs from the operating system', () => {
    expect(nextChoice(null, 'light')).toBe('dark');
    expect(nextChoice('dark', 'light')).toBeNull();
    expect(nextChoice(null, 'dark')).toBe('light');
    expect(nextChoice('light', 'dark')).toBeNull();
  });

  it('still switches when the operating system has changed to the stored choice', () => {
    expect(nextChoice('dark', 'dark')).toBe('light');
  });

  it.each([null, '', 'blue', 'DARK', { theme: 'dark' }])('ignores the stored value %j', (value) => {
    expect(toTheme(value)).toBeNull();
  });
});
