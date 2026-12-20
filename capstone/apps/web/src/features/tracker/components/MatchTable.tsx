import { COMPETITION_LABEL, type Match } from '../data/schema';
import { formatDate } from '../lib/format';
import { resultOf } from '../lib/streaks';
import { ResultBadge } from './ResultBadge';

interface MatchTableProps {
  /** Đã sắp xếp mới -> cũ. */
  matches: Match[];
}

export function MatchTable({ matches }: MatchTableProps) {
  return (
    <section aria-labelledby="history-title">
      <h3 id="history-title" className="subsection-title">
        Lịch sử trận đấu
      </h3>
      {/* tabIndex + role region: bảng cuộn ngang trên màn hình hẹp vẫn cuộn được bằng bàn phím. */}
      <div className="table-scroll" role="region" aria-labelledby="history-caption" tabIndex={0}>
        <table className="match-table">
          <caption id="history-caption">
            {matches.length} trận, mới nhất ở trên
          </caption>
          <thead>
            <tr>
              <th scope="col">Ngày</th>
              <th scope="col">Đối thủ</th>
              <th scope="col">Giải</th>
              <th scope="col">Sân</th>
              <th scope="col">Tỉ số</th>
              <th scope="col">Kết quả</th>
            </tr>
          </thead>
          <tbody>
            {matches.map((match) => (
              <tr key={match.id}>
                <td>
                  <time dateTime={match.date}>{formatDate(match.date)}</time>
                </td>
                <th scope="row">{match.opponent}</th>
                <td>{COMPETITION_LABEL[match.competition]}</td>
                <td>{match.venue === 'home' ? 'Sân nhà' : 'Sân khách'}</td>
                <td className="match-table__score">
                  {match.goalsFor} – {match.goalsAgainst}
                </td>
                <td>
                  <ResultBadge result={resultOf(match)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}