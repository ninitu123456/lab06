import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createTwoFilesPatch } from 'diff';
import ts from 'typescript';
import { repoRoot, resolveExistingFile, toRepoRelative } from './sandbox.js';

export interface PatchRequest {
  /** Đường dẫn file, tương đối với repo root. */
  file: string;
  /** Đoạn code hiện tại — phải xuất hiện ĐÚNG 1 lần trong file. */
  search: string;
  /** Đoạn code thay thế. */
  replace: string;
  /** true -> chỉ sinh diff, không ghi file. */
  dryRun?: boolean;
}

export interface PatchResult {
  file: string;
  applied: boolean;
  diff: string;
  linesAdded: number;
  linesRemoved: number;
}

export class PatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PatchError';
  }
}

const SYNTAX_CHECKED = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs']);

function countOccurrences(haystack: string, needle: string): number {
  let count = 0;
  let index = haystack.indexOf(needle);
  while (index !== -1) {
    count += 1;
    index = haystack.indexOf(needle, index + needle.length);
  }
  return count;
}

/** Hàm thuần: thay đúng 1 chỗ và sinh unified diff (a/… b/…). */
export function buildPatch(relPath: string, original: string, search: string, replace: string) {
  if (search.length === 0) throw new PatchError('search must not be empty');
  if (search === replace) throw new PatchError('replace is identical to search (nothing to change)');

  const occurrences = countOccurrences(original, search);
  if (occurrences === 0) throw new PatchError(`search text not found in ${relPath}`);
  if (occurrences > 1) {
    throw new PatchError(`search text matches ${occurrences} places in ${relPath}; include more context to make it unique`);
  }

  // Dùng hàm thay thế để `$&`, `$1`... trong code mới KHÔNG bị hiểu thành pattern của String.replace.
  const updated = original.replace(search, () => replace);
  const diff = createTwoFilesPatch(`a/${relPath}`, `b/${relPath}`, original, updated, undefined, undefined, {
    context: 3,
  });

  const body = diff.split('\n').filter((line) => !line.startsWith('+++') && !line.startsWith('---'));
  const linesAdded = body.filter((line) => line.startsWith('+')).length;
  const linesRemoved = body.filter((line) => line.startsWith('-')).length;
  return { updated, diff, linesAdded, linesRemoved };
}

/** Lỗi CÚ PHÁP (không phải lỗi kiểu) của file TS/TSX/JS/JSX. File loại khác -> []. */
export function syntaxErrors(relPath: string, text: string): string[] {
  if (!SYNTAX_CHECKED.has(path.extname(relPath))) return [];
  const output = ts.transpileModule(text, {
    fileName: relPath,
    reportDiagnostics: true,
    compilerOptions: { jsx: ts.JsxEmit.Preserve, target: ts.ScriptTarget.ESNext },
  });
  return (output.diagnostics ?? []).map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'));
}

/** Sandbox -> đọc -> diff -> kiểm tra cú pháp -> (ghi). */
export async function applyPatch(request: PatchRequest, root: string = repoRoot()): Promise<PatchResult> {
  const fullPath = await resolveExistingFile(request.file, root);
  const relPath = toRepoRelative(fullPath, await realRoot(root));
  const original = await readFile(fullPath, 'utf8');

  const { updated, diff, linesAdded, linesRemoved } = buildPatch(relPath, original, request.search, request.replace);

  // Chỉ chặn khi bản vá LÀM PHÁT SINH lỗi cú pháp mới (file vốn đã lỗi thì không đổ cho bản vá).
  const before = syntaxErrors(relPath, original);
  const after = syntaxErrors(relPath, updated);
  if (after.length > before.length) {
    throw new PatchError(`Patch would break the syntax of ${relPath}: ${after[0] ?? 'unknown error'}`);
  }

  if (!request.dryRun) await writeFile(fullPath, updated, 'utf8');
  return { file: relPath, applied: !request.dryRun, diff, linesAdded, linesRemoved };
}

async function realRoot(root: string): Promise<string> {
  const { realpath } = await import('node:fs/promises');
  return realpath(root);
}