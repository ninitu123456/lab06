import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod/v4';
import { auditPreview, PreviewAuditSchema } from '../lib/previewAudit.js';
import { toToolResult } from '../lib/toolResult.js';

export const AUDIT_PREVIEW_A11Y = 'audit_preview_a11y';

export function registerAuditPreviewA11y(server: McpServer, previewOrigins: readonly string[]): void {
  server.registerTool(
    AUDIT_PREVIEW_A11Y,
    {
      title: 'Audit a preview build for WCAG 2.2 AA',
      description:
        'Opens a preview build in headless Chromium, captures its accessibility tree (ARIA snapshot) and runs ' +
        `axe-core with WCAG A and AA rules. Allowed origins: ${previewOrigins.join(', ')}. Read-only.`,
      inputSchema: z.object({ url: z.string().max(2_000).describe(`Preview page, e.g. "${previewOrigins[0]}/"`) }),
      outputSchema: PreviewAuditSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    ({ url }) => toToolResult(AUDIT_PREVIEW_A11Y, () => auditPreview(url, previewOrigins)),
  );
}
