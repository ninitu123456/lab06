import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod/v4';
import { applyPatch } from '../lib/patch.js';
import { log } from '../log.js';

export function registerProposeA11yPatch(server: McpServer): void {
  server.registerTool(
    'propose_a11y_patch',
    {
      title: 'Apply an accessibility fix (MUTATING)',
      description:
        'WRITES a file in the repo: replaces ONE exact snippet (`search`, must occur exactly once) with `replace`, ' +
        'returns the unified diff, and refuses changes that break TS/TSX syntax. Paths are sandboxed to the repo ' +
        '(.env*, .git, node_modules are blocked). Call it only for a concrete WCAG fix found by audit_wcag_route; ' +
        'the user must approve every call. Use dryRun: true to preview the diff without writing.',
      inputSchema: z.object({
        file: z.string().min(1).describe('File path relative to the repo root, e.g. "apps/web/src/components/PostCard.tsx"'),
        search: z.string().min(1).describe('Exact current code to replace (copy it verbatim, include enough context)'),
        replace: z.string().describe('New code'),
        reason: z.string().min(1).describe('Which WCAG problem this fixes, e.g. "button-name: icon button has no label"'),
        dryRun: z.boolean().default(false).describe('true = only return the diff, do not write'),
      }),
      outputSchema: z.object({
        file: z.string(),
        applied: z.boolean(),
        reason: z.string(),
        diff: z.string(),
        linesAdded: z.number().int(),
        linesRemoved: z.number().int(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    },
    async ({ file, search, replace, reason, dryRun }) => {
      log(`propose_a11y_patch: ${file} (dryRun=${dryRun}) — ${reason}`);
      try {
        const result = await applyPatch({ file, search, replace, dryRun });
        const header = result.applied
          ? `Applied patch to ${result.file} (+${result.linesAdded} / -${result.linesRemoved}).`
          : `Dry run for ${result.file} (+${result.linesAdded} / -${result.linesRemoved}), nothing written.`;
        return {
          content: [{ type: 'text', text: `${header}\nReason: ${reason}\n\n\`\`\`diff\n${result.diff}\`\`\`` }],
          structuredContent: { ...result, reason },
        };
      } catch (error) {
        // Sandbox / search không khớp / phá cú pháp -> isError để LLM sửa lại input, file KHÔNG bị đổi.
        const message = error instanceof Error ? error.message : String(error);
        log(`propose_a11y_patch refused: ${message}`);
        return { isError: true, content: [{ type: 'text', text: `Patch refused: ${message}` }] };
      }
    },
  );
}