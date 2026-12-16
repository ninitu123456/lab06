import { formatGoalDifference } from '../lib/format';
import type { RankedTeam } from '../lib/standings';
import { Movement } from './Movement';

interface StandingsTableProps {
  table: RankedTeam[];
  club: string;
  round: number;
  relegationSpots: number;
}

/** Cột viết tắt cho gọn; trình đọc màn hình nghe tên đầy đủ. */
const STAT_COLUMNS = [
  { short: 'Đ', full: 'Số trận đã đấu' },
  { short: 'T', full: 'Thắng' },
  { short: 'H', full: 'Hoà' },
  { short: 'B', full: 'Thua' },
  { short: 'BT–BB', full: 'Bàn thắng – bàn thua' },
  { short: 'HS', full: 'Hiệu số' },
] as const;

export function StandingsTable({ table, club, round, relegationSpots }: StandingsTableProps) {
  return (
    <section aria-labelledby="standings-title">
      <h2 id="standings-title" className="section-title">
        Bảng xếp hạng
      </h2>
      <div className="table-scroll" role="region" aria-labelledby="standings-caption" tabIndex={0}>
        <table className="match-table standings-table">
          <caption id="standings-caption">
            Giải vô địch sau vòng {round}, {relegationSpots} đội cuối bảng xuống hạng
          </caption>
          <thead>
            <tr>
              <th scope="col">Hạng</th>
              <th scope="col">
                <span aria-hidden="true">±</span>
                <span className="visually-hidden">Thay đổi so với vòng trước</span>
              </th>
              <th scope="col">Đội</th>
              <th scope="col">Điểm</th>
              {STAT_COLUMNS.map((column) => (
                <th key={column.short} scope="col">
                  <span aria-hidden="true">{column.short}</span>
                  <span className="visually-hidden">{column.full}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.map((row) => {
              const isClub = row.team === club;
              const isSecondFromBottom = row.position === table.length - 1;
              return (
                <tr key={row.team} aria-current={isClub ? 'true' : undefined} className={row.inRelegationZone ? 'is-relegation' : undefined}>
                  <td>{row.position}</td>
                  <td>
                    <Movement movement={row.movement} />
                  </td>
                  <th scope="row">
                    {row.team}
                    {isClub && <span className="tag tag--club">Đội nhà</span>}
                    {isClub && isSecondFromBottom && <span className="tag tag--crisis">Áp chót</span>}
                    {row.inRelegationZone && <span className="tag tag--warning">Xuống hạng</span>}
                  </th>
                  <td className="standings-table__points">{row.points}</td>
                  <td>{row.played}</td>
                  <td>{row.won}</td>
                  <td>{row.drawn}</td>
                  <td>{row.lost}</td>
                  <td>
                    {row.goalsFor}–{row.goalsAgainst}
                  </td>
                  <td>{formatGoalDifference(row.goalDifference)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
