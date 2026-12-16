import { formatDate, formatGoalDifference } from '../lib/format';
import type { Run, StreakSummary } from '../lib/streaks';

interface StatCardsProps {
  summary: StreakSummary;
}

function runDates(run: Run): string | null {
  if (!run.from || !run.to) return null;
  return run.from === run.to ? formatDate(run.from) : `${formatDate(run.from)} – ${formatDate(run.to)}`;
}

export function StatCards({ summary }: StatCardsProps) {
  const { currentLosing, longestLosing, currentWinless, record } = summary;

  const cards = [
    { title: 'Đang thua liên tiếp', value: `${currentLosing} trận`, detail: 'Tính tới trận gần nhất' },
    { title: 'Chuỗi thua dài nhất', value: `${longestLosing.length} trận`, detail: runDates(longestLosing) },
    { title: 'Chưa thắng', value: `${currentWinless} trận`, detail: 'Thua hoặc hoà liên tiếp' },
    {
      title: 'Thắng – hoà – thua',
      value: `${record.won} – ${record.drawn} – ${record.lost}`,
      detail: `Hiệu số ${formatGoalDifference(record.goalDifference)}`,
    },
  ];

  return (
    <section aria-labelledby="stats-title">
      <h3 id="stats-title" className="subsection-title">
        Thống kê chuỗi
      </h3>
      <ul className="stat-cards">
        {cards.map((card) => (
          <li key={card.title} className="stat-card">
            <h4 className="stat-card__title">{card.title}</h4>
            <p className="stat-card__value">{card.value}</p>
            {card.detail && <p className="stat-card__detail">{card.detail}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}