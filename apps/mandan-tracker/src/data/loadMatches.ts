import raw from './matches.json';
import { MatchesFileSchema, type MatchesFile } from './schema';

/**
 * Validate dữ liệu bằng Zod trước khi dùng. JSON sai -> ném lỗi ngay
 * (test đỏ trong CI -> không deploy được dữ liệu hỏng).
 */
export function parseMatchesFile(input: unknown): MatchesFile {
  const parsed = MatchesFileSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(`Invalid matches.json at ${issue?.path.join('.') ?? '?'}: ${issue?.message ?? 'unknown'}`);
  }
  return parsed.data;
}

export const matchesFile: MatchesFile = parseMatchesFile(raw);