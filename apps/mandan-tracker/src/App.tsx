import { useMemo, useState } from 'react';
import { CompetitionFilter, type CompetitionFilterValue } from './components/CompetitionFilter';
import { FormGuide } from './components/FormGuide';
import { MatchTable } from './components/MatchTable';
import { SentryTestButton } from './components/SentryTestButton';
import { StatCards } from './components/StatCards';
import { StreakHero } from './components/StreakHero';
import { matchesFile } from './data/loadMatches';
import { sortByDate, summarize } from './lib/streaks';

// Đọc 1 lần khi nạp module (không đọc trong render).
const showSentryTest = new URLSearchParams(window.location.search).has('sentry-test');

export default function App() {
  const [competition, setCompetition] = useState<CompetitionFilterValue>('all');

  const matches = useMemo(
    () => (competition === 'all' ? matchesFile.matches : matchesFile.matches.filter((m) => m.competition === competition)),
    [competition],
  );
  const summary = useMemo(() => summarize(matches), [matches]);
  const newestFirst = useMemo(() => sortByDate(matches).reverse(), [matches]);

  return (
    <>
      <header className="site-header">
        <p className="site-header__club">{matchesFile.club}</p>
      </header>

      <main className="site-main">
        <h1>Streak Tracker — mùa {matchesFile.season}</h1>
        {showSentryTest && <SentryTestButton />}
        <CompetitionFilter value={competition} onChange={setCompetition} />
        <StreakHero streak={summary.current} club={matchesFile.club} />
        <StatCards summary={summary} />
        <FormGuide form={summary.form} />
        <MatchTable matches={newestFirst} />
      </main>

      <footer className="site-footer">
        <p>Dữ liệu: src/data/matches.json · Lab 6 Homework 3</p>
      </footer>
    </>
  );
}