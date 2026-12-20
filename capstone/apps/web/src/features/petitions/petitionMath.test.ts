import { describe, expect, it } from 'vitest';
import { displayedCount, progressPercent } from './petitionMath';

const base = { server: 10, live: undefined, confirmed: null, optimisticFloor: null };

describe('displayedCount', () => {
  it('takes the highest of server, live and confirmed counts', () => {
    expect(displayedCount(base)).toBe(10);
    expect(displayedCount({ ...base, live: 14 })).toBe(14);
    expect(displayedCount({ ...base, live: 12, confirmed: 13 })).toBe(13);
  });

  it('never goes backwards when a stale live event arrives', () => {
    expect(displayedCount({ ...base, server: 20, live: 15 })).toBe(20);
  });

  it('optimistic floor shows +1 immediately', () => {
    expect(displayedCount({ ...base, optimisticFloor: 11 })).toBe(11);
  });

  it('does not double count when our own live event arrives before the response', () => {
    expect(displayedCount({ ...base, live: 11, optimisticFloor: 11 })).toBe(11);
  });
});

describe('progressPercent', () => {
  it('rounds and caps at 100', () => {
    expect(progressPercent(1, 3)).toBe(33);
    expect(progressPercent(5000, 1000)).toBe(100);
    expect(progressPercent(5, 0)).toBe(0);
  });
});