import { z } from 'zod';

export const COMPETITIONS = ['league', 'cup', 'friendly'] as const;
export const COMPETITION_LABEL: Record<(typeof COMPETITIONS)[number], string> = {
  league: 'Giải vô địch',
  cup: 'Cúp',
  friendly: 'Giao hữu',
};

// Kết quả KHÔNG lưu trong JSON mà tính từ tỉ số -> không thể nhập "W" cho trận thua 0–2.
export const MatchSchema = z.object({
  id: z.string().min(1),
  date: z.iso.date(),
  competition: z.enum(COMPETITIONS),
  opponent: z.string().trim().min(1),
  venue: z.enum(['home', 'away']),
  goalsFor: z.number().int().min(0),
  goalsAgainst: z.number().int().min(0),
});

export const MatchesFileSchema = z
  .object({
    club: z.string().min(1),
    season: z.string().min(1),
    matches: z.array(MatchSchema),
  })
  .refine((file) => new Set(file.matches.map((m) => m.id)).size === file.matches.length, {
    error: 'Match ids must be unique',
    path: ['matches'],
  });

export type Match = z.infer<typeof MatchSchema>;
export type Competition = Match['competition'];
export type MatchesFile = z.infer<typeof MatchesFileSchema>;

/** Một dòng thống kê của bảng xếp hạng. Thứ hạng hiện tại KHÔNG lưu ở đây mà do `rankTable` tính. */
export const StandingSchema = z
  .object({
    team: z.string().trim().min(1),
    played: z.number().int().min(0),
    won: z.number().int().min(0),
    drawn: z.number().int().min(0),
    lost: z.number().int().min(0),
    goalsFor: z.number().int().min(0),
    goalsAgainst: z.number().int().min(0),
    points: z.number().int().min(0),
    previousPosition: z.number().int().min(1),
  })
  .refine((row) => row.won + row.drawn + row.lost === row.played, { error: 'won + drawn + lost must equal played', path: ['played'] })
  .refine((row) => row.won * 3 + row.drawn === row.points, { error: 'points must equal 3 * won + drawn', path: ['points'] });

export const StandingsFileSchema = z
  .object({
    season: z.string().min(1),
    round: z.number().int().min(1),
    relegationSpots: z.number().int().min(1),
    teams: z.array(StandingSchema).min(2),
  })
  .refine((file) => new Set(file.teams.map((t) => t.team)).size === file.teams.length, {
    error: 'Team names must be unique',
    path: ['teams'],
  })
  .refine((file) => [...file.teams].map((t) => t.previousPosition).sort((a, b) => a - b).every((p, i) => p === i + 1), {
    error: 'previousPosition must be a permutation of 1..n',
    path: ['teams'],
  })
  .refine((file) => file.relegationSpots < file.teams.length, {
    error: 'relegationSpots must be smaller than the number of teams',
    path: ['relegationSpots'],
  });

export const MOODS = ['angry', 'sad', 'hopeful', 'ironic'] as const;

export const ReactionSchema = z.object({
  id: z.string().min(1),
  matchId: z.string().min(1),
  author: z.string().trim().min(1).max(40),
  mood: z.enum(MOODS),
  text: z.string().trim().min(1).max(200),
});

export const ReactionsFileSchema = z
  .object({ reactions: z.array(ReactionSchema) })
  .refine((file) => new Set(file.reactions.map((r) => r.id)).size === file.reactions.length, {
    error: 'Reaction ids must be unique',
    path: ['reactions'],
  });

export type Standing = z.infer<typeof StandingSchema>;
export type StandingsFile = z.infer<typeof StandingsFileSchema>;
export type Mood = (typeof MOODS)[number];
export type Reaction = z.infer<typeof ReactionSchema>;
