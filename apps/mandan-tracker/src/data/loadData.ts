import type { z } from 'zod';
import rawMatches from './matches.json';
import rawReactions from './reactions.json';
import { MatchesFileSchema, ReactionsFileSchema, StandingsFileSchema, type MatchesFile, type Reaction, type StandingsFile } from './schema';
import rawStandings from './standings.json';

/**
 * Validate dữ liệu bằng Zod trước khi dùng. JSON sai -> ném lỗi ngay
 * (test đỏ trong CI -> không deploy được dữ liệu hỏng).
 */
function parseFile<T>(name: string, schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(`Invalid ${name} at ${issue?.path.join('.') ?? '?'}: ${issue?.message ?? 'unknown'}`);
  }
  return parsed.data;
}

export const parseMatchesFile = (input: unknown): MatchesFile => parseFile('matches.json', MatchesFileSchema, input);
export const parseStandingsFile = (input: unknown): StandingsFile => parseFile('standings.json', StandingsFileSchema, input);

/** Mỗi phản ứng phải gắn với một trận có thật trong matches.json. */
export function parseReactionsFile(input: unknown, matchIds: ReadonlySet<string>): Reaction[] {
  const { reactions } = parseFile('reactions.json', ReactionsFileSchema, input);
  const orphan = reactions.find((reaction) => !matchIds.has(reaction.matchId));
  if (orphan) throw new Error(`Invalid reactions.json: reaction "${orphan.id}" points to unknown match "${orphan.matchId}"`);
  return reactions;
}

export const matchesFile = parseMatchesFile(rawMatches);
export const standingsFile = parseStandingsFile(rawStandings);
export const reactions = parseReactionsFile(rawReactions, new Set(matchesFile.matches.map((match) => match.id)));
