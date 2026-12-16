import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod/v4';
import { scanDirectory } from '../lib/secretScanner.js';
import { log } from '../log.js';

const FindingSchema = z.object({
  file: z.string(),
  line: z.number().int(),
  column: z.number().int(),
  kind: z.enum([
    'private-key',
    'cloud-api-key',
    'connection-string-credentials',
    'hardcoded-secret',
    'vite-secret-env',
    'process-env-in-client',
  ]),
  excerpt: z.string(),
});

export function registerScanEnvSecrets(server: McpServer): void {
  server.registerTool(
    'scan_env_secrets',
    {
      title: 'Scan env & secret leaks (AST + regex)',
      description:
        'Parses every JS/TS source file with the TypeScript AST and reports hardcoded secrets in string literals, ' +
        'secret-looking VITE_* env vars, and process.env used in browser code. Comments are ignored. ' +
        'Never opens .env files. Secret values are masked. Read-only.',
      inputSchema: z.object({
        dir: z.string().min(1).describe('Directory to scan, e.g. "apps/web" (relative to the repo root)'),
      }),
      outputSchema: z.object({
        dir: z.string(),
        clean: z.boolean(),
        filesScanned: z.number().int(),
        findingCount: z.number().int(),
        findings: z.array(FindingSchema),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ dir }) => {
      log(`scan_env_secrets: ${dir}`);
      try {
        const { filesScanned, findings } = await scanDirectory(dir);
        const structuredContent = {
          dir,
          clean: findings.length === 0,
          filesScanned,
          findingCount: findings.length,
          findings,
        };
        const summary =
          findings.length === 0
            ? `Clean: ${filesScanned} file(s) scanned, zero leaked secrets.`
            : `Found ${findings.length} potential leak(s) in ${filesScanned} file(s):\n` +
              findings.map((f) => `- [${f.kind}] ${f.file}:${f.line}:${f.column} ${f.excerpt}`).join('\n');
        return { content: [{ type: 'text', text: summary }], structuredContent };
      } catch (error) {
        // Lỗi dự kiến (sai đường dẫn...) -> isError để LLM tự sửa input, KHÔNG làm sập process.
        const message = error instanceof Error ? error.message : String(error);
        log(`scan_env_secrets failed: ${message}`);
        return { isError: true, content: [{ type: 'text', text: `Scan failed: ${message}` }] };
      }
    },
  );
}