import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod/v4';
import type { GitHubReader } from '../lib/github.js';
import { buildPrDiff } from '../lib/prDiff.js';
import { toToolResult } from '../lib/toolResult.js';

export const GET_PR_DIFF = 'get_pr_diff';

export const PrDiffSchema = z.object({
  pull_number: z.number().int(),
  title: z.string(),
  base_ref: z.string(),
  head_sha: z.string(),
  /** Tổng số file GitHub báo, kể cả file không được trả về. */
  changed_files: z.number().int(),
  files: z.array(
    z.object({
      path: z.string(),
      status: z.string(),
      additions: z.number().int(),
      deletions: z.number().int(),
      patch: z.string(),
      truncated: z.boolean(),
    }),
  ),
  skipped: z.array(
    z.object({
      path: z.string(),
      reason: z.enum(['sensitive', 'lockfile', 'generated', 'binary_or_too_large', 'size_limit']),
    }),
  ),
});

export function registerGetPrDiff(server: McpServer, github: GitHubReader): void {
  server.registerTool(
    GET_PR_DIFF,
    {
      title: 'Read the diff of a pull request',
      description:
        'Returns the changed files of a pull request in the configured repository. Each patch line starts with its ' +
        'line number in the new version. Lockfiles, binaries, generated and sensitive files are listed in "skipped" ' +
        'without their content. Large patches are cut ("truncated"). Read-only.',
      inputSchema: z.object({ pull_number: z.number().int().positive().describe('Pull request number, e.g. 12') }),
      outputSchema: PrDiffSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    ({ pull_number }) =>
      toToolResult(GET_PR_DIFF, async () => {
        const [pull, changed] = await Promise.all([
          github.getPullRequest(pull_number),
          github.listChangedFiles(pull_number),
        ]);
        return {
          pull_number: pull.number,
          title: pull.title,
          base_ref: pull.base.ref,
          head_sha: pull.head.sha,
          changed_files: pull.changed_files,
          ...buildPrDiff(changed),
        };
      }),
  );
}
