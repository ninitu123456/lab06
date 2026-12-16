import type { Dirent } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { tool } from 'ai';
import { z } from 'zod';
import { entryKind } from '../lib/entries.js';
import { resolveExistingFile, resolveInsideRoot, toRepoRelative } from '../lib/sandbox.js';

const SEARCHABLE = new Set(['.ts', '.tsx', '.js', '.jsx', '.css']);
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage']);
const MAX_MATCHES = 30;
const MAX_LINES = 300;

export interface SourceMatch {
  file: string;
  line: number;
  text: string;
}

async function* walk(dir: string): AsyncGenerator<string> {
  let entries: Dirent[];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const kind = await entryKind(entry, full);
    if (kind === 'directory' && !SKIP_DIRS.has(entry.name)) yield* walk(full);
    else if (kind === 'file' && !entry.name.startsWith('.env') && SEARCHABLE.has(path.extname(entry.name))) yield full;
  }
}

/** Tìm chuỗi (phân biệt hoa thường) trong source frontend. */
export async function searchSource(root: string, sourceDir: string, query: string): Promise<SourceMatch[]> {
  const base = resolveInsideRoot(sourceDir, root);
  const matches: SourceMatch[] = [];
  for await (const file of walk(base)) {
    const lines = (await readFile(file, 'utf8')).split('\n');
    for (const [index, text] of lines.entries()) {
      if (!text.includes(query)) continue;
      matches.push({ file: toRepoRelative(file, root), line: index + 1, text: text.trim().slice(0, 200) });
      if (matches.length >= MAX_MATCHES) return matches;
    }
  }
  return matches;
}

/** Đọc file trong sandbox, kèm số dòng (tối đa 300 dòng mỗi lần). */
export async function readSource(root: string, file: string, startLine = 1, endLine = startLine + MAX_LINES - 1) {
  const full = await resolveExistingFile(file, root);
  const lines = (await readFile(full, 'utf8')).split('\n');
  const from = Math.max(1, startLine);
  const to = Math.min(lines.length, endLine, from + MAX_LINES - 1);
  const numbered = lines
    .slice(from - 1, to)
    .map((text, i) => `${String(from + i).padStart(4, ' ')}| ${text}`)
    .join('\n');
  return { file: toRepoRelative(full, root), totalLines: lines.length, from, to, content: numbered };
}

/** 2 tool CHỈ ĐỌC chạy trong agent (không cần duyệt): giúp LLM tìm đúng đoạn JSX trước khi đề xuất patch. */
export function createSourceTools(root: string, sourceDir: string) {
  return {
    search_source: tool({
      description:
        `Search the frontend source (${sourceDir}) for an exact, case-sensitive text such as a class name, ` +
        'aria-label, or JSX snippet seen in an axe violation. Returns file (repo-relative), line and text. Read-only.',
      inputSchema: z.object({ query: z.string().min(2).max(200) }),
      execute: async ({ query }) => ({ query, matches: await searchSource(root, sourceDir, query) }),
    }),
    read_source_file: tool({
      description:
        'Read a repo file with line numbers (max 300 lines per call). Use it to copy the EXACT current code ' +
        'into the `search` field of propose_a11y_patch. Read-only; .env files are blocked.',
      inputSchema: z.object({
        file: z.string().min(1).describe('Repo-relative path, e.g. "apps/web/src/components/PostCard.tsx"'),
        startLine: z.number().int().min(1).optional(),
        endLine: z.number().int().min(1).optional(),
      }),
      execute: async ({ file, startLine, endLine }) => readSource(root, file, startLine, endLine),
    }),
  };
}