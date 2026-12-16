import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod/v4';
import { resolveInsideRoot, repoRoot, toRepoRelative } from '../lib/sandbox.js';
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
    'env-file-not-ignored',
  ]),
  excerpt: z.string(),
  note: z.string().optional(),
});

export function registerScanEnvSecrets(server: McpServer): void {
  server.registerTool(
    'scan_env_secrets',
    {
      title: 'Scan env & secret leaks (AST + regex)',
      description:
        'Parses every JS/TS source file with the TypeScript AST and reports hardcoded secrets in string literals, ' +
        'secret-looking VITE_* env vars, and process.env used in browser code. Comments are ignored. ' +
        'Also reports .env files that git does not ignore (env-file-not-ignored, line 0), by file name only: ' +
        '.env files are never opened. Secret values are masked. Paths are sandboxed to the repo root. Read-only.',
      inputSchema: z.object({
        dir: z.string().min(1).describe('Directory to scan relative to the repo root, e.g. "apps/web" or "."'),
      }),
      outputSchema: z.object({
        dir: z.string(),
        clean: z.boolean(),
        filesScanned: z.number().int(),
        envFilesChecked: z.number().int(),
        findingCount: z.number().int(),
        findings: z.array(FindingSchema),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ dir }) => {
      log(`scan_env_secrets: ${dir}`);
      try {
        // Sandbox: chỉ quét bên trong repo root (chặn ../, .git, node_modules, .env*).
        const root = repoRoot();
        const fullDir = resolveInsideRoot(dir, root);
        const { filesScanned, envFilesChecked, findings } = await scanDirectory(fullDir, root);
        const shownDir = toRepoRelative(fullDir, root) || '.';

        const structuredContent = {
          dir: shownDir,
          clean: findings.length === 0,
          filesScanned,
          envFilesChecked,
          findingCount: findings.length,
          findings,
        };
        const summary =
          findings.length === 0
            ? `Clean: ${filesScanned} file(s) scanned in ${shownDir}, ${envFilesChecked === 0 ? 'no .env files' : `${envFilesChecked} .env file(s), all gitignored`}, zero leaked secrets.`
            : `Found ${findings.length} potential leak(s) in ${filesScanned} file(s) under ${shownDir}:\n` +
              findings.map((f) => `- [${f.kind}] ${f.file}:${f.line}:${f.column} ${f.excerpt}${f.note ? ` (${f.note})` : ''}`).join('\n');
        return { content: [{ type: 'text', text: summary }], structuredContent };
      } catch (error) {
        // Lỗi dự kiến (sai đường dẫn, ra ngoài sandbox...) -> isError để LLM tự sửa input, KHÔNG làm sập process.
        const message = error instanceof Error ? error.message : String(error);
        log(`scan_env_secrets failed: ${message}`);
        return { isError: true, content: [{ type: 'text', text: `Scan failed: ${message}` }] };
      }
    },
  );
}