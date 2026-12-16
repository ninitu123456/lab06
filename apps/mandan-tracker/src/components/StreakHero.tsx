import { describeStreak } from '../lib/format';
import type { Streak } from '../lib/streaks';

interface StreakHeroProps {
  streak: Streak | null;
  club: string;
}

export function StreakHero({ streak, club }: StreakHeroProps) {
  return (
    <section className={`hero hero--${streak?.result ?? 'none'}`} aria-labelledby="hero-title">
      <h2 id="hero-title" className="hero__label">
        Chuỗi hiện tại của {club}
      </h2>
      {streak ? (
        <p className="hero__value">
          <span className="hero__number">{streak.length}</span>{' '}
          <span className="hero__text">{describeStreak(streak.result, streak.length).replace(/^\d+ /, '')}</span>
        </p>
      ) : (
        <p className="hero__value">Chưa có trận nào.</p>
      )}
    </section>
  );
}