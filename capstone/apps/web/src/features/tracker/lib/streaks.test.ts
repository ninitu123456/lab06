import { describe, expect, it } from 'vitest';
import type { Match } from '../data/schema';
import {
  currentLosingStreak,
  currentRun,
  currentStreak,
  form,
  longestLosingStreak,
  longestRun,
  record,
  resultOf,
  sortByDate,
  summarize,
} from './streaks';

let seq = 0;
/** Tạo trận từ tỉ số "2-1"; ngày tăng dần theo thứ tự gọi. */
function m(score: string, date?: string): Match {
  seq += 1;
  const [goalsFor, goalsAgainst] = score.split('-').map(Number) as [number, number];
  return {
    id: `m${String(seq).padStart(3, '0')}`,
    date: date ?? `2026-01-${String(seq % 28 || 28).padStart(2, '0')}`,
    competition: 'league',
    opponent: 'Đối thủ',
    venue: 'home',
    goalsFor,
    goalsAgainst,
  };
}

/** Chuỗi trận theo ngày tăng dần: "W D L" -> 3 trận. */
function season(results: string): Match[] {
  const scoreOf = { W: '1-0', D: '1-1', L: '0-1' } as const;
  return results
    .split(' ')
    .filter(Boolean)
    .map((r, i) => m(scoreOf[r as keyof typeof scoreOf], `2026-02-${String(i + 1).padStart(2, '0')}`));
}

const isWin = (r: string) => r === 'W';
const isUnbeaten = (r: string) => r !== 'L';

describe('resultOf', () => {
  it('derives W/D/L from the score', () => {
    expect([resultOf(m('2-1')), resultOf(m('0-0')), resultOf(m('0-3'))]).toEqual(['W', 'D', 'L']);
  });
});

describe('sortByDate', () => {
  it('sorts oldest first without mutating the input', () => {
    const input = [m('1-0', '2026-03-10'), m('1-0', '2026-03-01')];
    const sorted = sortByDate(input);
    expect(sorted.map((x) => x.date)).toEqual(['2026-03-01', '2026-03-10']);
    expect(input[0]?.date).toBe('2026-03-10');
  });
});

describe('currentStreak', () => {
  it('returns null for no matches', () => {
    expect(currentStreak([])).toBeNull();
  });

  it('counts the same result backwards from the latest match', () => {
    expect(currentStreak(season('L W D W W W'))).toEqual({ result: 'W', length: 3 });
    expect(currentStreak(season('W W L'))).toEqual({ result: 'L', length: 1 });
  });

  it('a draw breaks a winning streak', () => {
    expect(currentStreak(season('W W W D'))).toEqual({ result: 'D', length: 1 });
  });

  it('does not depend on the input order', () => {
    const matches = season('W L W W');
    expect(currentStreak([...matches].reverse())).toEqual({ result: 'W', length: 2 });
  });
});

describe('longestRun', () => {
  it('finds the longest winning run with its dates', () => {
    expect(longestRun(season('W W L W W W D W'), isWin)).toEqual({
      length: 3,
      from: '2026-02-04',
      to: '2026-02-06',
    });
  });

  it('unbeaten runs include draws', () => {
    expect(longestRun(season('W D W L D D W W L'), isUnbeaten).length).toBe(4);
  });

  it('is 0 when the condition never holds', () => {
    expect(longestRun(season('L L'), isWin)).toEqual({ length: 0 });
    expect(longestRun([], isWin)).toEqual({ length: 0 });
  });

  it('prefers the most recent run on ties', () => {
    expect(longestRun(season('W W L W W'), isWin)).toMatchObject({ from: '2026-02-04', to: '2026-02-05' });
  });
});

describe('currentRun', () => {
  it('counts the current unbeaten run', () => {
    expect(currentRun(season('L W D W'), isUnbeaten)).toBe(3);
    expect(currentRun(season('W W L'), isUnbeaten)).toBe(0);
  });
});

// Slide 21 & 32: "streak-edge regression tests" cho bộ đếm chuỗi thua.
describe('losing streak edges', () => {
  it.each([
    ['no matches', '', 0],
    ['every match lost', 'L L L L L', 5],
    ['a single loss', 'L', 1],
    ['a draw just ended the streak', 'L L L D', 0],
    ['a win just ended the streak', 'L L L W', 0],
    ['losses after a draw count from the draw', 'L L D L L L', 3],
    ['first loss after a win', 'W W W L', 1],
    ['never lost', 'W D W', 0],
  ])('%s', (_name, results, expected) => {
    expect(currentLosingStreak(season(results))).toBe(expected);
  });

  it('does not depend on the input order', () => {
    expect(currentLosingStreak([...season('W L L')].reverse())).toBe(2);
  });

  it('longest streak is split by a draw and by a win', () => {
    expect(longestLosingStreak(season('L L D L L L W L'))).toEqual({ length: 3, from: '2026-02-04', to: '2026-02-06' });
  });

  it('longest streak is 0 without losses or matches', () => {
    expect(longestLosingStreak([])).toEqual({ length: 0 });
    expect(longestLosingStreak(season('W D'))).toEqual({ length: 0 });
  });

  it('prefers the current streak when it equals an older one', () => {
    expect(longestLosingStreak(season('L L W L L'))).toMatchObject({ from: '2026-02-04', to: '2026-02-05' });
  });
});

describe('form', () => {
  it('returns the last 5 results, newest first', () => {
    expect(form(season('L L W D W L W'))).toEqual(['W', 'L', 'W', 'D', 'W']);
  });

  it('returns fewer when fewer matches exist', () => {
    expect(form(season('W D'))).toEqual(['D', 'W']);
  });
});

describe('record', () => {
  it('totals W/D/L, goals and points (3 for a win, 1 for a draw)', () => {
    expect(record([m('3-1'), m('0-0'), m('1-2')])).toEqual({
      played: 3,
      won: 1,
      drawn: 1,
      lost: 1,
      goalsFor: 4,
      goalsAgainst: 3,
      goalDifference: 1,
      points: 4,
    });
  });
});

describe('summarize', () => {
  it('combines every metric', () => {
    const summary = summarize(season('L L L W D L L'));
    expect(summary).toMatchObject({
      current: { result: 'L', length: 2 },
      currentLosing: 2,
      longestLosing: { length: 3 },
      currentWinless: 3,
      form: ['L', 'L', 'D', 'W', 'L'],
      record: { played: 7, won: 1, drawn: 1, lost: 5, points: 4 },
    });
  });
});