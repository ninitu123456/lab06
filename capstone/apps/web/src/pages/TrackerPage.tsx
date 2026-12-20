import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { CompetitionFilter, type CompetitionFilterValue } from '../features/tracker/components/CompetitionFilter';
import { CrisisHero } from '../features/tracker/components/CrisisHero';
import { FanReactions, type FanStory } from '../features/tracker/components/FanReactions';
import { FormGuide } from '../features/tracker/components/FormGuide';
import { MatchTable } from '../features/tracker/components/MatchTable';
import { RelegationDelta } from '../features/tracker/components/RelegationDelta';
import { StandingsTable } from '../features/tracker/components/StandingsTable';
import { StatCards } from '../features/tracker/components/StatCards';
import { matchesFile, reactions, standingsFile } from '../features/tracker/data/loadData';
import { rankTable, standingsDelta } from '../features/tracker/lib/standings';
import { sortByDate, summarize } from '../features/tracker/lib/streaks';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import '../styles/tracker.css';

// Dữ liệu tĩnh đã qua Zod (loadData) -> tính 1 lần khi nạp module, không tính lại mỗi lần render.
// Khủng hoảng và bảng xếp hạng luôn nói về CẢ đội, không phụ thuộc bộ lọc giải.
const { club, season } = matchesFile;
const overall = summarize(matchesFile.matches);
const table = rankTable(standingsFile.teams, standingsFile.relegationSpots);
const delta = standingsDelta(table, club);
const stories: FanStory[] = sortByDate(matchesFile.matches)
  .reverse()
  .flatMap((match) =>
    reactions.filter((reaction) => reaction.matchId === match.id).map((reaction) => ({ reaction, match })),
  );

export default function TrackerPage() {
  useDocumentTitle(`${club} Crisis Tracker`);
  const [competition, setCompetition] = useState<CompetitionFilterValue>('all');

  const matches = useMemo(
    () =>
      competition === 'all'
        ? matchesFile.matches
        : matchesFile.matches.filter((match) => match.competition === competition),
    [competition],
  );
  const summary = useMemo(() => summarize(matches), [matches]);
  const newestFirst = useMemo(() => sortByDate(matches).reverse(), [matches]);

  return (
    <div className="tracker">
      <div>
        <h1>
          {club}: Crisis &amp; Table Tracker, mùa {season}
        </h1>
        <p className="lead">
          Chuỗi thua, cuộc đua trụ hạng và tiếng nói khán đài, tính trực tiếp từ dữ liệu trận đấu đã kiểm chứng.
        </p>
      </div>

      <CrisisHero summary={overall} club={club} />
      <RelegationDelta delta={delta} round={standingsFile.round} />
      <StandingsTable
        table={table}
        club={club}
        round={standingsFile.round}
        relegationSpots={standingsFile.relegationSpots}
      />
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

      <section aria-labelledby="pulse-actions-title">
        <h2 id="pulse-actions-title" className="section-title">
          Khán đài lên tiếng
        </h2>
        <p className="section-hint">Bức xúc với phong độ? Hãy góp tiếng nói có kiểm chứng thay vì chỉ bình luận.</p>
        <div className="pulse-actions">
          <Link className="button" to="/petition">
            Ký petition
          </Link>
          <Link className="button button--ghost" to="/dossiers">
            Xem hồ sơ bằng chứng
          </Link>
        </div>
      </section>

      <p className="section-hint">Giải đấu, đội bóng và người hâm mộ đều là hư cấu · logic dùng lại từ Lab 6 Homework 3.</p>
    </div>
  );
}