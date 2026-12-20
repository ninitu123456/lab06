import path from 'node:path';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod/v4';
import { log } from './log.js';
import { GUARD_PROBLEMS, scanApiGuards } from './scanners/apiGuards.js';
import { FORBIDDEN_RULES, scanForbiddenPatterns } from './scanners/forbiddenPatterns.js';
import { CONSENT_PROBLEMS, scanWebMcpConsent } from './scanners/webmcpConsent.js';

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;

/** Lỗi DỰ KIẾN (sai đường dẫn, file lạ) -> isError để LLM tự sửa input, KHÔNG làm sập process. */
function toolError(tool: string, error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  log(`${tool} failed: ${message}`);
  return { isError: true, content: [{ type: 'text' as const, text: `${tool} failed: ${message}` }] };
}

export function registerPulseAuditTools(server: McpServer): void {
  server.registerTool(
    'audit_forbidden_patterns',
    {
      title: 'Audit forbidden patterns (Slide 44 penalties)',
      description:
        'Scans a directory (usually capstone/apps) for forbidden dependencies (gridfs, multer, MCP SDK v1, react-scripts, request), ' +
        'ReactDOM.render, Heroku URLs, AI SDK maxSteps, MCP v1 server.tool()/SSE transport and explicit `any`. Test files are skipped. Read-only.',
      inputSchema: z.object({ dir: z.string().min(1).describe('Absolute path, e.g. <repo>/capstone/apps') }),
      outputSchema: z.object({
        dir: z.string(),
        clean: z.boolean(),
        findingCount: z.number().int(),
        findings: z.array(
          z.object({ rule: z.enum(FORBIDDEN_RULES), file: z.string(), line: z.number().int(), excerpt: z.string() }),
        ),
      }),
      annotations: READ_ONLY,
    },
    async ({ dir }) => {
      log(`audit_forbidden_patterns: ${dir}`);
      try {
        const findings = await scanForbiddenPatterns(path.resolve(dir));
        const text =
          findings.length === 0
            ? 'Forbidden patterns: CLEAN (0 findings).'
            : `Forbidden patterns: ${findings.length} finding(s)\n` +
              findings.map((f) => `- [${f.rule}] ${f.file}:${f.line} ${f.excerpt}`).join('\n');
        return {
          content: [{ type: 'text', text }],
          structuredContent: { dir, clean: findings.length === 0, findingCount: findings.length, findings },
        };
      } catch (error) {
        return toolError('audit_forbidden_patterns', error);
      }
    },
  );

  server.registerTool(
    'audit_api_guards',
    {
      title: 'Audit Express write routes',
      description:
        'Scans Express route files (usually capstone/apps/api/src/routes). Every POST/PUT/PATCH/DELETE route must use authGuard ' +
        '(Firebase Bearer -> 401) and every req.body must go through a Zod Schema.parse(). Read-only.',
      inputSchema: z.object({ dir: z.string().min(1).describe('Absolute path of the routes directory') }),
      outputSchema: z.object({
        dir: z.string(),
        passed: z.boolean(),
        routeCount: z.number().int(),
        findings: z.array(
          z.object({
            file: z.string(),
            line: z.number().int(),
            method: z.string(),
            path: z.string(),
            problem: z.enum(GUARD_PROBLEMS),
            excerpt: z.string(),
          }),
        ),
      }),
      annotations: READ_ONLY,
    },
    async ({ dir }) => {
      log(`audit_api_guards: ${dir}`);
      try {
        const { routeCount, findings } = await scanApiGuards(path.resolve(dir));
        const text =
          findings.length === 0
            ? `API guards: PASSED (${routeCount} write route(s), all guarded and validated).`
            : `API guards: FAILED (${findings.length} problem(s) in ${routeCount} write route(s))\n` +
              findings.map((f) => `- [${f.problem}] ${f.method} ${f.path} ${f.file}:${f.line}`).join('\n');
        return {
          content: [{ type: 'text', text }],
          structuredContent: { dir, passed: findings.length === 0, routeCount, findings },
        };
      } catch (error) {
        return toolError('audit_api_guards', error);
      }
    },
  );

  server.registerTool(
    'audit_webmcp_consent',
    {
      title: 'Audit WebMCP consent gates',
      description:
        'Reads the WebMCP tools file (usually capstone/apps/web/src/webmcp/tools.ts). Any tool that writes (sign/create/update/delete/upload) ' +
        'must declare consequentialHint and call deps.confirm() BEFORE the write. Read-only.',
      inputSchema: z.object({ file: z.string().min(1).describe('Absolute path of webmcp/tools.ts') }),
      outputSchema: z.object({
        file: z.string(),
        passed: z.boolean(),
        tools: z.array(
          z.object({
            name: z.string(),
            readOnly: z.boolean(),
            mutating: z.boolean(),
            consequential: z.boolean(),
            consentBeforeWrite: z.boolean(),
          }),
        ),
        findings: z.array(z.object({ tool: z.string(), problem: z.enum(CONSENT_PROBLEMS) })),
      }),
      annotations: READ_ONLY,
    },
    async ({ file }) => {
      log(`audit_webmcp_consent: ${file}`);
      try {
        const { tools, findings } = await scanWebMcpConsent(path.resolve(file));
        const writes = tools.filter((tool) => tool.mutating).length;
        const text =
          findings.length === 0
            ? `WebMCP consent: PASSED (${tools.length} tool(s), ${writes} write tool(s) behind consent).`
            : `WebMCP consent: FAILED\n` + findings.map((f) => `- [${f.problem}] ${f.tool}`).join('\n');
        return {
          content: [{ type: 'text', text }],
          structuredContent: { file, passed: findings.length === 0, tools, findings },
        };
      } catch (error) {
        return toolError('audit_webmcp_consent', error);
      }
    },
  );
}