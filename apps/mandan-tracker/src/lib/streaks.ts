import type { Match } from '../data/schema';

export type Result = 'W' | 'D' | 'L';

export interface Streak {
  result: Result;
  length: number;
}

export interface Run {
  length: number;
  /** Ngày trận đầu / cuối của chuỗi (undefined khi length = 0). */
  from?: string;
  to?: string;
}

export interface Record {
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
}

export interface StreakSummary {
  current: Streak | null;
  /** 0 nếu trận gần nhất không thua. */
  currentLosing: number;
  longestLosing: Run;
  /** Số trận liên tiếp gần nhất không thắng (thua hoặc hoà). */
  currentWinless: number;
  form: Result[];
  record: Record;
}

export const RESULT_LABEL: { [key in Result]: string } = { W: 'Thắng', D: 'Hoà', L: 'Thua' };

export function resultOf(match: Pick<Match, 'goalsFor' | 'goalsAgainst'>): Result {
  if (match.goalsFor > match.goalsAgainst) return 'W';
  if (match.goalsFor < match.goalsAgainst) return 'L';
  return 'D';
}

/** Cũ -> mới. Cùng ngày thì giữ thứ tự theo id. Không sửa mảng gốc. */
export function sortByDate(matches: readonly Match[]): Match[] {
  return [...matches].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

/** Chuỗi hiện tại: cùng một kết quả tính ngược từ trận gần nhất. */
export function currentStreak(matches: readonly Match[]): Streak | null {
  const sorted = sortByDate(matches);
  const last = sorted.at(-1);
  if (!last) return null;

  const result = resultOf(last);
  let length = 0;
  for (let i = sorted.length - 1; i >= 0 && resultOf(sorted[i]!) === result; i--) length += 1;
  return { result, length };
}

/** Chuỗi dài nhất thoả `predicate` (chuỗi ra sau thắng nếu bằng độ dài -> ưu tiên chuỗi gần đây). */
export function longestRun(matches: readonly Match[], predicate: (result: Result) => boolean): Run {
  const sorted = sortByDate(matches);
  let best: Run = { length: 0 };
  let start = -1;

  sorted.forEach((match, index) => {
    if (!predicate(resultOf(match))) {
      start = -1;
      return;
    }
    if (start === -1) start = index;
    const length = index - start + 1;
    if (length >= best.length) best = { length, from: sorted[start]!.date, to: match.date };
  });
  return best;
}

/** Số trận liên tiếp gần nhất thoả `predicate`. */
export function currentRun(matches: readonly Match[], predicate: (result: Result) => boolean): number {
  const sorted = sortByDate(matches);
  let length = 0;
  for (let i = sorted.length - 1; i >= 0 && predicate(resultOf(sorted[i]!)); i--) length += 1;
  return length;
}

const isLoss = (r: Result) => r === 'L';
const isWinless = (r: Result) => r !== 'W';

/** Chuỗi thua hiện tại. Trận hoà hoặc thắng gần nhất cắt chuỗi -> 0. */
export function currentLosingStreak(matches: readonly Match[]): number {
  return currentRun(matches, isLoss);
}

/** Chuỗi thua dài nhất kèm ngày đầu / cuối. */
export function longestLosingStreak(matches: readonly Match[]): Run {
  return longestRun(matches, isLoss);
}

/** Phong độ n trận gần nhất, MỚI NHẤT TRƯỚC. */
export function form(matches: readonly Match[], count = 5): Result[] {
  return sortByDate(matches).slice(-count).reverse().map(resultOf);
}

export function record(matches: readonly Match[]): Record {
  const totals = matches.reduce(
    (acc, match) => {
      const result = resultOf(match);
      acc.won += result === 'W' ? 1 : 0;
      acc.drawn += result === 'D' ? 1 : 0;
      acc.lost += result === 'L' ? 1 : 0;
      acc.goalsFor += match.goalsFor;
      acc.goalsAgainst += match.goalsAgainst;
      return acc;
    },
    { won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0 },
  );
  return {
    played: matches.length,
    ...totals,
    goalDifference: totals.goalsFor - totals.goalsAgainst,
    points: totals.won * 3 + totals.drawn,
  };
}

export function summarize(matches: readonly Match[]): StreakSummary {
  return {
    current: currentStreak(matches),
    currentLosing: currentLosingStreak(matches),
    longestLosing: longestLosingStreak(matches),
    currentWinless: currentRun(matches, isWinless),
    form: form(matches),
    record: record(matches),
  };
}