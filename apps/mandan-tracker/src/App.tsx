import { useMemo, useState } from 'react';
import { CompetitionFilter, type CompetitionFilterValue } from './components/CompetitionFilter';
import { CrisisHero } from './components/CrisisHero';
import { FanReactions, type FanStory } from './components/FanReactions';
import { FormGuide } from './components/FormGuide';
import { MatchTable } from './components/MatchTable';
import { RelegationDelta } from './components/RelegationDelta';
import { SentryTestButton } from './components/SentryTestButton';
import { StandingsTable } from './components/StandingsTable';
import { StatCards } from './components/StatCards';
import { matchesFile, reactions, standingsFile } from './data/loadData';
import { rankTable, standingsDelta } from './lib/standings';
import { sortByDate, summarize } from './lib/streaks';

// Đọc 1 lần khi nạp module (không đọc trong render).
const showSentryTest = new URLSearchParams(window.location.search).has('sentry-test');

// Dữ liệu tĩnh -> tính 1 lần, không phụ thuộc bộ lọc giải: khủng hoảng và bảng xếp hạng luôn nói về cả đội.
const { club, season } = matchesFile;
const overall = summarize(matchesFile.matches);
const table = rankTable(standingsFile.teams, standingsFile.relegationSpots);
const delta = standingsDelta(table, club);
const stories: FanStory[] = sortByDate(matchesFile.matches)
  .reverse()
  .flatMap((match) => reactions.filter((reaction) => reaction.matchId === match.id).map((reaction) => ({ reaction, match })));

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
        <p className="site-header__club">{club}</p>
      </header>

      <main className="site-main">
        <h1>Crisis &amp; Table Tracker, mùa {season}</h1>
        {showSentryTest && <SentryTestButton />}
        <CrisisHero summary={overall} club={club} />
        <RelegationDelta delta={delta} round={standingsFile.round} />
        <StandingsTable table={table} club={club} round={standingsFile.round} relegationSpots={standingsFile.relegationSpots} />
        <FanReactions stories={stories} />
        <section className="analysis" aria-labelledby="analysis-title">
          <h2 id="analysis-title" className="section-title">
            Phân tích theo giải
          </h2>
          <CompetitionFilter value={competition} onChange={setCompetition} />
          <StatCards summary={summary} />
          <FormGuide form={summary.form} />
          <MatchTable matches={newestFirst} />
        </section>
      </main>

      <footer className="site-footer">
        <p>Giải đấu, đội bóng và người hâm mộ đều là hư cấu · Lab 6 Homework 3</p>
      </footer>
    </>
  );
}