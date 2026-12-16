import { describe, expect, it } from 'vitest';
import type { Standing } from '../data/schema';
import { rankTable, standingsDelta } from './standings';

/** Đội với điểm, bàn thắng, bàn thua; các số còn lại không ảnh hưởng tới xếp hạng. */
function team(name: string, points: number, goalsFor = 10, goalsAgainst = 10, previousPosition = 1): Standing {
  return { team: name, played: 0, won: 0, drawn: 0, lost: 0, goalsFor, goalsAgainst, points, previousPosition };
}
const names = (teams: Standing[]) => rankTable(teams).map((row) => row.team);

describe('rankTable', () => {
  it('sorts by points first', () => {
    expect(names([team('A', 3), team('B', 9), team('C', 6)])).toEqual(['B', 'C', 'A']);
  });

  it('breaks equal points by goal difference, then goals scored, then name', () => {
    expect(names([team('A', 5, 10, 12), team('B', 5, 10, 8)])).toEqual(['B', 'A']);
    expect(names([team('A', 5, 8, 8), team('B', 5, 12, 12)])).toEqual(['B', 'A']);
    expect(names([team('Đồng Nai', 5), team('Cần Thơ', 5), team('Ea Súp', 5)])).toEqual(['Cần Thơ', 'Đồng Nai', 'Ea Súp']);
  });

  it('computes movement, goal difference and the relegation zone without mutating the input', () => {
    const input = [team('A', 1, 2, 9, 2), team('B', 9, 9, 2, 3), team('C', 5, 5, 5, 1)];
    const table = rankTable(input, 1);
    expect(table.map((r) => [r.team, r.position, r.movement, r.goalDifference, r.inRelegationZone])).toEqual([
      ['B', 1, 2, 7, false],
      ['C', 2, -1, 0, false],
      ['A', 3, -1, -7, true],
    ]);
    expect(input.map((t) => t.team)).toEqual(['A', 'B', 'C']);
  });

  it('handles an empty table', () => {
    expect(rankTable([])).toEqual([]);
  });
});

describe('standingsDelta', () => {
  const table = rankTable(
    [
      team('Top', 30, 10, 10, 1),
      team('Safe', 14, 10, 10, 2),
      team('Above', 10, 10, 10, 4),
      team('Us', 8, 10, 10, 3),
      team('Bottom', 5, 10, 10, 5),
    ],
    3,
  );

  it('second from bottom: gaps to the team above, safety and the bottom', () => {
    expect(standingsDelta(table, 'Us')).toEqual({
      team: 'Us',
      size: 5,
      position: 4,
      previousPosition: 3,
      movement: -1,
      isSecondFromBottom: true,
      inRelegationZone: true,
      gapAbove: 2,
      teamAbove: 'Above',
      gapToSafety: 6,
      safetyTeam: 'Safe',
      gapToBottom: 3,
      bottomTeam: 'Bottom',
    });
  });

  it('bottom of the table: nothing below', () => {
    expect(standingsDelta(table, 'Bottom')).toMatchObject({ position: 5, isSecondFromBottom: false, gapAbove: 3, gapToBottom: 0 });
  });

  it('safe team: no gap to safety', () => {
    expect(standingsDelta(table, 'Safe')).toMatchObject({ inRelegationZone: false, isSecondFromBottom: false, gapToSafety: 0 });
  });

  it('leader: no team above', () => {
    expect(standingsDelta(table, 'Top')).toMatchObject({ position: 1, gapAbove: null, teamAbove: null });
  });

  it('level on points with the team above: gap is 0, goal difference decides', () => {
    const level = rankTable([team('A', 9), team('B', 4, 9, 5), team('C', 4, 5, 9), team('D', 1)], 2);
    expect(standingsDelta(level, 'C')).toMatchObject({ isSecondFromBottom: true, gapAbove: 0, teamAbove: 'B' });
  });

  it('throws a clear error for an unknown team', () => {
    expect(() => standingsDelta(table, 'Nobody FC')).toThrow('Team "Nobody FC" is not in the standings');
    expect(() => standingsDelta([], 'Us')).toThrow('not in the standings');
  });
});
