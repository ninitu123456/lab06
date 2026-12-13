import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod/v4';
import { log } from '../log.js';
import { scanWcagButtons } from '../scanners/wcagButtons.js';

const FindingSchema = z.object({
  file: z.string(),
  line: z.number().int(),
  kind: z.enum(['clickable-non-button', 'button-missing-type', 'button-no-accessible-name']),
  excerpt: z.string(),
  rule: z.string(),
});

export function registerAuditWcagButtons(server: McpServer): void {
  server.registerTool(
    'audit_wcag_buttons',
    {
      title: 'Audit WCAG buttons',
      description:
        'Statically scans .tsx/.jsx components for clickable <div>/<span>, <button> without explicit type, ' +
        'and icon-only buttons without an accessible name (WCAG 2.2 AA). Read-only.',
      inputSchema: z.object({
        dir: z.string().min(1).describe('Frontend source directory, e.g. apps/web/src'),
      }),
      outputSchema: z.object({
        dir: z.string(),
        passed: z.boolean(),
        violationCount: z.number().int(),
        violations: z.array(FindingSchema),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ dir }) => {
      log(`audit_wcag_buttons: scanning ${dir}`);
      try {
        const violations = await scanWcagButtons(dir);
        const structuredContent = { dir, passed: violations.length === 0, violationCount: violations.length, violations };
        const summary = violations.length === 0
          ? 'Pass: all interactive elements use semantic, labelled <button> elements.'
          : `Found ${violations.length} WCAG violation(s):\n` +
            violations.map((v) => `- [${v.kind}] ${v.file}:${v.line} ${v.excerpt}`).join('\n');
        return { content: [{ type: 'text', text: summary }], structuredContent };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        log(`audit_wcag_buttons failed: ${message}`);
        return { isError: true, content: [{ type: 'text', text: `Audit failed: ${message}` }] };
      }
    },
  );
}