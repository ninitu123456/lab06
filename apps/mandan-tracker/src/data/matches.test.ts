import { describe, expect, it } from 'vitest';
import { summarize } from '../lib/streaks';
import { matchesFile, parseMatchesFile } from './loadMatches';

describe('matches.json (real data)', () => {
  it('passes the Zod contract', () => {
    expect(matchesFile.club).toBe('Man Dan FC');
    expect(matchesFile.matches.length).toBeGreaterThan(0);
  });

  it('produces the expected headline numbers', () => {
    const summary = summarize(matchesFile.matches);
    expect(summary.current).toEqual({ result: 'W', length: 4 });
    expect(summary.record).toMatchObject({ played: 20, won: 12, drawn: 5, lost: 3 });
  });
});

describe('parseMatchesFile (bad data is rejected)', () => {
  const valid = {
    club: 'Man Dan FC',
    season: '2026',
    matches: [
      { id: 'a', date: '2026-01-01', competition: 'league', opponent: 'X', venue: 'home', goalsFor: 1, goalsAgainst: 0 },
    ],
  };

  it('accepts a valid file', () => {
    expect(parseMatchesFile(valid).matches).toHaveLength(1);
  });

  it('rejects negative goals, bad dates, unknown competitions and duplicate ids', () => {
    const first = valid.matches[0]!;
    expect(() => parseMatchesFile({ ...valid, matches: [{ ...first, goalsFor: -1 }] })).toThrow('goalsFor');
    expect(() => parseMatchesFile({ ...valid, matches: [{ ...first, date: '16/12/2026' }] })).toThrow('date');
    expect(() => parseMatchesFile({ ...valid, matches: [{ ...first, competition: 'nba' }] })).toThrow('competition');
    expect(() => parseMatchesFile({ ...valid, matches: [first, first] })).toThrow('unique');
  });
});