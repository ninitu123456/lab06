import { describe, expect, it } from 'vitest';
import { rankTable, standingsDelta } from '../lib/standings';
import { record, summarize } from '../lib/streaks';
import { matchesFile, parseMatchesFile, parseReactionsFile, parseStandingsFile, reactions, standingsFile } from './loadData';

describe('matches.json (real data)', () => {
  it('passes the Zod contract', () => {
    expect(matchesFile.club).toBe('Man Dan FC');
    expect(matchesFile.matches.length).toBeGreaterThan(0);
  });

  it('produces the expected headline numbers', () => {
    const summary = summarize(matchesFile.matches);
    expect(summary).toMatchObject({ currentLosing: 5, longestLosing: { length: 5 }, currentWinless: 10 });
    expect(summary.record).toMatchObject({ played: 20, won: 3, drawn: 4, lost: 13 });
  });
});

describe('standings.json (real data)', () => {
  const table = rankTable(standingsFile.teams, standingsFile.relegationSpots);

  it('puts Man Dan FC second from bottom with the expected gaps', () => {
    expect(standingsDelta(table, matchesFile.club)).toMatchObject({
      position: 9,
      previousPosition: 8,
      isSecondFromBottom: true,
      gapAbove: 1,
      gapToSafety: 5,
      gapToBottom: 1,
    });
  });

  it('agrees with the league matches in matches.json', () => {
    const league = record(matchesFile.matches.filter((match) => match.competition === 'league'));
    expect(table.find((row) => row.team === matchesFile.club)).toMatchObject({ ...league });
  });

  it('is a possible league table: wins = losses and goals for = goals against', () => {
    const sum = (key: 'won' | 'lost' | 'goalsFor' | 'goalsAgainst') =>
      standingsFile.teams.reduce((total, team) => total + team[key], 0);
    expect(sum('won')).toBe(sum('lost'));
    expect(sum('goalsFor')).toBe(sum('goalsAgainst'));
  });
});

describe('parseStandingsFile (bad data is rejected)', () => {
  const row = { team: 'A', played: 1, won: 1, drawn: 0, lost: 0, goalsFor: 1, goalsAgainst: 0, points: 3, previousPosition: 1 };
  const other = { ...row, team: 'B', won: 0, lost: 1, points: 0, previousPosition: 2 };
  const file = { season: '2026', round: 1, relegationSpots: 1, teams: [row, other] };

  it('accepts a valid file', () => {
    expect(parseStandingsFile(file).teams).toHaveLength(2);
  });

  it('rejects wrong totals, duplicate teams, bad previous positions and too many relegation spots', () => {
    expect(() => parseStandingsFile({ ...file, teams: [{ ...row, points: 4 }, other] })).toThrow('points');
    expect(() => parseStandingsFile({ ...file, teams: [{ ...row, played: 2 }, other] })).toThrow('played');
    expect(() => parseStandingsFile({ ...file, teams: [row, { ...other, team: 'A' }] })).toThrow('unique');
    expect(() => parseStandingsFile({ ...file, teams: [row, { ...other, previousPosition: 1 }] })).toThrow('permutation');
    expect(() => parseStandingsFile({ ...file, relegationSpots: 2 })).toThrow('relegationSpots');
  });
});

describe('reactions.json', () => {
  const reaction = { id: 'r1', matchId: 'm1', author: 'fan', mood: 'sad', text: 'Buồn' };

  it('real data has reactions for the latest match', () => {
    expect(reactions.filter((r) => r.matchId === '2026-20').length).toBeGreaterThan(0);
  });

  it('rejects unknown matches, unknown moods and duplicate ids', () => {
    const ids = new Set(['m1']);
    expect(parseReactionsFile({ reactions: [reaction] }, ids)).toHaveLength(1);
    expect(() => parseReactionsFile({ reactions: [{ ...reaction, matchId: 'x' }] }, ids)).toThrow('unknown match "x"');
    expect(() => parseReactionsFile({ reactions: [{ ...reaction, mood: 'bored' }] }, ids)).toThrow('mood');
    expect(() => parseReactionsFile({ reactions: [reaction, reaction] }, ids)).toThrow('unique');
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