import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { tool } from 'ai';
import { z } from 'zod';

export const ApplyPatchInputSchema = z.object({
  file: z.string().min(1).describe('Path relative to the patch root, e.g. components/PostCard.tsx'),
  search: z.string().min(1).describe('Exact snippet to replace. Must occur exactly once in the file.'),
  replace: z.string().describe('Replacement snippet'),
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

export async function applyPatchToFile(patchRoot: string, input: ApplyPatchInput): Promise<string> {
  const target = resolveInsideRoot(patchRoot, input.file);
  const source = await readFile(target, 'utf8');
  const occurrences = source.split(input.search).length - 1;
  if (occurrences !== 1) {
    throw new Error(`Refused: search snippet found ${occurrences} times in ${input.file} (expected exactly 1)`);
  }
  await writeFile(target, source.replace(input.search, input.replace), 'utf8');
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
      'or security finding. Requires explicit human approval before it runs.',
    inputSchema: ApplyPatchInputSchema,
    execute: async (input) => applyPatchToFile(patchRoot, input),
  });
}