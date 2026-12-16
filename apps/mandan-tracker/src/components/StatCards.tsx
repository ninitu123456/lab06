import { formatDate } from '../lib/format';
import type { Run, StreakSummary } from '../lib/streaks';

interface StatCardsProps {
  summary: StreakSummary;
}

function runDates(run: Run): string | null {
  if (!run.from || !run.to) return null;
  return run.from === run.to ? formatDate(run.from) : `${formatDate(run.from)} – ${formatDate(run.to)}`;
}

export function StatCards({ summary }: StatCardsProps) {
  const { longestWin, currentUnbeaten, longestUnbeaten, record } = summary;

  const cards = [
    { title: 'Chuỗi thắng dài nhất', value: `${longestWin.length} trận`, detail: runDates(longestWin) },
    { title: 'Bất bại hiện tại', value: `${currentUnbeaten} trận`, detail: 'Thắng hoặc hoà liên tiếp' },
    { title: 'Bất bại dài nhất', value: `${longestUnbeaten.length} trận`, detail: runDates(longestUnbeaten) },
    {
      title: 'Thành tích',
      value: `${record.points} điểm`,
      detail: `${record.won} thắng – ${record.drawn} hoà – ${record.lost} thua · Hiệu số ${record.goalDifference > 0 ? '+' : ''}${record.goalDifference}`,
    },
  ];

  return (
    <section aria-labelledby="stats-title">
      <h2 id="stats-title" className="section-title">
        Thống kê chuỗi
      </h2>
      <ul className="stat-cards">
        {cards.map((card) => (
          <li key={card.title} className="stat-card">
            <h3 className="stat-card__title">{card.title}</h3>
            <p className="stat-card__value">{card.value}</p>
            {card.detail && <p className="stat-card__detail">{card.detail}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}