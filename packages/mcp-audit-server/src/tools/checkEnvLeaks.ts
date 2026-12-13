import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod/v4';
import { log } from '../log.js';
import { scanEnvLeaks } from '../scanners/envLeaks.js';

const FindingSchema = z.object({
  file: z.string(),
  line: z.number().int(),
  kind: z.enum([
    'private-key',
    'service-account',
    'aws-access-key',
    'hardcoded-secret',
    'heroku-url',
    'vite-secret-env',
    'env-not-gitignored',
  ]),
  excerpt: z.string(),
});

export function registerCheckEnvLeaks(server: McpServer): void {
  server.registerTool(
    'check_env_leaks',
    {
      title: 'Check env & secret leaks',
      description:
        'Scans a project directory for hardcoded secrets, private keys, service-account JSON, ' +
        'VITE_* secrets, dead *.herokuapp.com URLs and .env files that are not gitignored. Read-only.',
      inputSchema: z.object({
        dir: z.string().min(1).describe('Absolute or relative path of the directory to scan'),
      }),
      outputSchema: z.object({
        dir: z.string(),
        clean: z.boolean(),
        findingCount: z.number().int(),
        findings: z.array(FindingSchema),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ dir }) => {
      log(`check_env_leaks: scanning ${dir}`);
      try {
        const findings = await scanEnvLeaks(dir);
        const structuredContent = { dir, clean: findings.length === 0, findingCount: findings.length, findings };
        const summary = findings.length === 0
          ? 'Clean: zero leaked credentials detected.'
          : `Found ${findings.length} potential leak(s):\n` +
            findings.map((f) => `- [${f.kind}] ${f.file}:${f.line} ${f.excerpt}`).join('\n');
        return { content: [{ type: 'text', text: summary }], structuredContent };
      } catch (error) {
        // Lỗi DỰ KIẾN (sai đường dẫn...) -> isError để LLM tự sửa input, KHÔNG làm sập process.
        const message = error instanceof Error ? error.message : String(error);
        log(`check_env_leaks failed: ${message}`);
        return { isError: true, content: [{ type: 'text', text: `Scan failed: ${message}` }] };
      }
    },
  );
}