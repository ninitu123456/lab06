import type { Standing } from '../data/schema';

export interface RankedTeam extends Standing {
  position: number;
  goalDifference: number;
  /** Dương = lên hạng, âm = tụt hạng so với vòng trước. */
  movement: number;
  inRelegationZone: boolean;
}

export interface StandingsDelta {
  team: string;
  size: number;
  position: number;
  previousPosition: number;
  movement: number;
  isSecondFromBottom: boolean;
  inRelegationZone: boolean;
  /** Điểm kém đội ngay trên; null nếu đang đầu bảng. */
  gapAbove: number | null;
  teamAbove: string | null;
  /** Điểm kém đội cuối cùng trong vùng an toàn; 0 nếu chính đội này đã an toàn. */
  gapToSafety: number;
  safetyTeam: string;
  /** Điểm hơn đội bét bảng; 0 nếu chính đội này bét bảng. */
  gapToBottom: number;
  bottomTeam: string;
}

const goalDifference = (team: Standing) => team.goalsFor - team.goalsAgainst;

/** Điểm → hiệu số → bàn thắng → tên (thứ tự tiếng Việt). Không sửa mảng gốc. */
export function rankTable(teams: readonly Standing[], relegationSpots = 0): RankedTeam[] {
  return [...teams]
    .sort(
      (a, b) =>
        b.points - a.points ||
        goalDifference(b) - goalDifference(a) ||
        b.goalsFor - a.goalsFor ||
        a.team.localeCompare(b.team, 'vi'),
    )
    .map((team, index) => ({
      ...team,
      position: index + 1,
      goalDifference: goalDifference(team),
      movement: team.previousPosition - (index + 1),
      inRelegationZone: index >= teams.length - relegationSpots,
    }));
}

/** Vị trí của một đội và khoảng cách điểm tới các mốc quan trọng. `table` là kết quả của `rankTable`. */
export function standingsDelta(table: readonly RankedTeam[], team: string): StandingsDelta {
  const index = table.findIndex((row) => row.team === team);
  const row = table[index];
  const bottom = table.at(-1);
  const lastSafe = table.findLast((candidate) => !candidate.inRelegationZone);
  if (!row || !bottom) throw new Error(`Team "${team}" is not in the standings`);
  if (!lastSafe) throw new Error('The standings have no safe position');

  const above = table[index - 1];
  return {
    team,
    size: table.length,
    position: row.position,
    previousPosition: row.previousPosition,
    movement: row.movement,
    isSecondFromBottom: row.position === table.length - 1,
    inRelegationZone: row.inRelegationZone,
    gapAbove: above ? above.points - row.points : null,
    teamAbove: above?.team ?? null,
    gapToSafety: row.inRelegationZone ? lastSafe.points - row.points : 0,
    safetyTeam: lastSafe.team,
    gapToBottom: row.points - bottom.points,
    bottomTeam: bottom.team,
  };
}
