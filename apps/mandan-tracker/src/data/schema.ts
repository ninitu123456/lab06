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