import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { tool } from 'ai';
import ts from 'typescript';
import { z } from 'zod';

export const ApplyPatchInputSchema = z.object({
  file: z.string().min(1).describe('Path relative to the patch root, e.g. components/PostCard.tsx'),
  search: z
    .string()
    .min(1)
    .describe('Exact snippet to replace. Must occur exactly once. When changing a JSX tag, include the WHOLE element (opening AND closing tag).'),
  replace: z.string().describe('Replacement snippet. Must keep the file syntactically valid.'),
  reason: z.string().min(1).describe('Accessibility/security reason for the change (shown to the human reviewer)'),
});
export type ApplyPatchInput = z.infer<typeof ApplyPatchInputSchema>;

/** Giải đường dẫn và CHẶN mọi file nằm ngoài patchRoot (chống path traversal "../../.env"). */
export function resolveInsideRoot(patchRoot: string, file: string): string {
  const root = path.resolve(patchRoot);
  const target = path.resolve(root, file);
  const relative = path.relative(root, target);
  if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Refused: "${file}" is outside the patch root`);
  }
  if (!/\.(tsx|jsx|ts|css)$/.test(target)) {
    throw new Error(`Refused: only .tsx/.jsx/.ts/.css files can be patched`);
  }
  return target;
}

/** Trả về lỗi cú pháp TS/JSX đầu tiên (nếu có) — dùng compiler thật, không đoán bằng regex. */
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

/** Tính nội dung sau patch và kiểm tra mọi điều kiện; KHÔNG ghi đĩa. */
export async function previewPatch(patchRoot: string, input: ApplyPatchInput): Promise<{ target: string; next: string }> {
  const target = resolveInsideRoot(patchRoot, input.file);
  let source: string;
  try {
    source = await readFile(target, 'utf8');
  } catch {
    // Báo rõ cho model biết đường dẫn phải tính từ đâu để nó tự sửa ở lần gọi sau.
    throw new Error(
      `Refused: file not found: "${input.file}". "file" must be relative to the patch root ` +
        `(${path.resolve(patchRoot)}), e.g. the exact "file" value returned by audit_wcag_buttons for that directory.`,
    );
  }
  const occurrences = source.split(input.search).length - 1;
  if (occurrences !== 1) {
    throw new Error(`Refused: search snippet found ${occurrences} times in ${input.file} (expected exactly 1)`);
  }
  const next = source.replace(input.search, input.replace);
  const syntaxError = findSyntaxError(target, next);
  if (syntaxError) {
    throw new Error(
      `Refused: patch would break ${input.file} (${syntaxError}). ` +
        'Include the whole JSX element, opening AND closing tag, in search/replace.',
    );
  }
  return { target, next };
}

export async function applyPatchToFile(patchRoot: string, input: ApplyPatchInput): Promise<string> {
  const { target, next } = await previewPatch(patchRoot, input);
  await writeFile(target, next, 'utf8');
  return `Patched ${input.file}: ${input.reason}`;
}

/**
 * MUTATING tool: ghi file lên đĩa. Bản thân tool KHÔNG tự hỏi người dùng —
 * việc chặn nằm ở ToolLoopAgent qua toolApproval: { applyPatch: 'user-approval' }.
 */
export function createApplyPatchTool(patchRoot: string) {
  return tool({
    description:
      'Apply a small, exact search-and-replace patch to a frontend source file to fix an accessibility ' +
      'or security finding. The result must stay syntactically valid (replace whole JSX elements). ' +
      'Requires explicit human approval before it runs.',
    inputSchema: ApplyPatchInputSchema,
    execute: async (input) => applyPatchToFile(patchRoot, input),
  });
}
