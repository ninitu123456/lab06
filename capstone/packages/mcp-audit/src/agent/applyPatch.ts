import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { tool } from 'ai';
import ts from 'typescript';
import { z } from 'zod';

export const ApplyPatchInputSchema = z.object({
  file: z.string().min(1).describe('Path RELATIVE to capstone/apps, e.g. api/src/routes/reels.ts'),
  search: z.string().min(1).describe('Exact snippet to replace. Must occur exactly once.'),
  replace: z.string().describe('Replacement snippet. Must keep the file syntactically valid.'),
  reason: z.string().min(1).describe('Security/accessibility reason, shown to the human reviewer'),
});
export type ApplyPatchInput = z.infer<typeof ApplyPatchInputSchema>;

/** Chặn path traversal và mọi file không phải mã nguồn (đặc biệt .env, package.json, lockfile). */
export function resolveInsideRoot(patchRoot: string, file: string): string {
  const root = path.resolve(patchRoot);
  const target = path.resolve(root, file);
  const relative = path.relative(root, target);
  if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Refused: "${file}" is outside the patch root`);
  }
  if (/(^|[\\/])\.env/i.test(relative) || relative.split(/[\\/]/).includes('node_modules')) {
    throw new Error('Refused: env files and node_modules can never be patched');
  }
  if (!/\.(tsx|ts|css)$/.test(target)) {
    throw new Error('Refused: only .ts/.tsx/.css files can be patched');
  }
  return target;
}

/** Lỗi cú pháp TS/JSX đầu tiên (compiler thật, không đoán bằng regex). */
export function findSyntaxError(fileName: string, code: string): string | null {
  if (fileName.endsWith('.css')) return null;
  const { diagnostics = [] } = ts.transpileModule(code, {
    fileName,
    reportDiagnostics: true,
    compilerOptions: { jsx: ts.JsxEmit.Preserve, target: ts.ScriptTarget.ES2022 },
  });
  const first = diagnostics[0];
  return first ? ts.flattenDiagnosticMessageText(first.messageText, '\n') : null;
}

export async function applyPatchToFile(patchRoot: string, input: ApplyPatchInput): Promise<string> {
  const target = resolveInsideRoot(patchRoot, input.file);
  let source: string;
  try {
    source = await readFile(target, 'utf8');
  } catch {
    throw new Error(`Refused: file not found "${input.file}" (path must be relative to ${path.resolve(patchRoot)})`);
  }
  const occurrences = source.split(input.search).length - 1;
  if (occurrences !== 1) {
    throw new Error(`Refused: search snippet found ${occurrences} times in ${input.file} (expected exactly 1)`);
  }
  const next = source.replace(input.search, input.replace);
  const syntaxError = findSyntaxError(target, next);
  if (syntaxError) throw new Error(`Refused: patch would break ${input.file} (${syntaxError})`);
  await writeFile(target, next, 'utf8');
  return `Patched ${input.file}: ${input.reason}`;
}

/** Tool GHI file: bản thân không tự hỏi; ToolLoopAgent chặn bằng toolApproval 'user-approval'. */
export function createApplyPatchTool(patchRoot: string) {
  return tool({
    description:
      'Apply a small exact search-and-replace patch to a source file under capstone/apps to fix a finding. ' +
      'Requires explicit human approval before it runs.',
    inputSchema: ApplyPatchInputSchema,
    execute: async (input) => applyPatchToFile(patchRoot, input),
  });
}