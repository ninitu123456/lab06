import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod/v4';
import { auditUrl } from '../lib/wcagAudit.js';
import { log } from '../log.js';

const ViolationSchema = z.object({
  id: z.string(),
  impact: z.string(),
  help: z.string(),
  helpUrl: z.string(),
  wcag: z.array(z.string()),
  nodes: z.array(z.object({ target: z.string(), html: z.string() })),
});

const UnnamedControlSchema = z.object({
  role: z.string(),
  line: z.number().int(),
  text: z.string(),
});

export function registerAuditWcagRoute(server: McpServer): void {
  server.registerTool(
    'audit_wcag_route',
    {
      title: 'Audit a route for WCAG 2.2 AA (Playwright a11y tree + axe-core)',
      description:
        'Opens a locally running page in headless Chromium, reads its accessibility tree (ARIA snapshot) to find ' +
        'interactive controls without an accessible name, and runs axe-core with WCAG 2.0/2.1/2.2 A+AA rules. ' +
        'Only localhost URLs are allowed. Read-only.',
      inputSchema: z.object({
        url: z.string().min(1).describe('Full URL of the running page, e.g. "http://localhost:5173/"'),
      }),
      outputSchema: z.object({
        url: z.string(),
        title: z.string(),
        passed: z.boolean(),
        violationCount: z.number().int(),
        violations: z.array(ViolationSchema),
        unnamedControls: z.array(UnnamedControlSchema),
        ariaSnapshot: z.string(),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ url }) => {
      log(`audit_wcag_route: ${url}`);
      try {
        const result = await auditUrl(url);
        const lines = [
          result.passed
            ? `PASS: ${result.url} has no WCAG A/AA violations and no unnamed controls.`
            : `FAIL: ${result.url} — ${result.violationCount} axe violation(s), ${result.unnamedControls.length} unnamed control(s).`,
          ...result.violations.map(
            (v) => `- [${v.impact}] ${v.id} (${v.wcag.join(', ')}): ${v.help} @ ${v.nodes.map((n) => n.target).join(' | ')}`,
          ),
          ...result.unnamedControls.map((c) => `- unnamed ${c.role} (aria snapshot line ${c.line})`),
        ];
        return { content: [{ type: 'text', text: lines.join('\n') }], structuredContent: { ...result } };
      } catch (error) {
        // URL sai / host không được phép / server chưa chạy -> isError, không làm sập process.
        const message = error instanceof Error ? error.message : String(error);
        log(`audit_wcag_route failed: ${message}`);
        return { isError: true, content: [{ type: 'text', text: `Audit failed: ${message}` }] };
      }
    },
  );
}