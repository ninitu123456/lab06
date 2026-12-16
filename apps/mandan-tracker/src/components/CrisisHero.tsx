import { formatDate } from '../lib/format';
import type { StreakSummary } from '../lib/streaks';

interface CrisisHeroProps {
  summary: StreakSummary;
  club: string;
}

/** Mức độ luôn có CHỮ; màu viền chỉ là tín hiệu phụ (WCAG 1.4.1). */
function severity(losses: number): { level: 'calm' | 'warning' | 'crisis'; label: string } {
  if (losses >= 5) return { level: 'crisis', label: 'Khủng hoảng' };
  if (losses >= 1) return { level: 'warning', label: 'Báo động' };
  return { level: 'calm', label: 'Đã dứt chuỗi thua' };
}

export function CrisisHero({ summary, club }: CrisisHeroProps) {
  const { currentLosing, longestLosing, currentWinless } = summary;
  const { level, label } = severity(currentLosing);
  const isSeasonWorst = currentLosing > 0 && currentLosing === longestLosing.length;

  return (
    <section className={`hero hero--${level}`} aria-labelledby="hero-title">
      <div className="hero__top">
        <h2 id="hero-title" className="hero__label">
          Chuỗi thua hiện tại của {club}
        </h2>
        <p className={`tag tag--${level}`}>{label}</p>
      </div>
      <p className="hero__value">
        <span className="hero__number">{currentLosing}</span> trận thua liên tiếp
      </p>
      <p className="hero__detail">
        {isSeasonWorst && longestLosing.from && `Dài nhất mùa này, bắt đầu từ ${formatDate(longestLosing.from)}. `}
        {currentWinless > 0 && `Đã ${currentWinless} trận chưa biết mùi chiến thắng.`}
      </p>
    </section>
  );
}
