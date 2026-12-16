import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod/v4';
import { toToolResult } from '../lib/toolResult.js';
import { measureWebVitals, WebVitalsSchema } from '../lib/webVitals.js';

export const MEASURE_WEB_VITALS = 'measure_web_vitals';

export function registerMeasureWebVitals(server: McpServer, previewOrigins: readonly string[]): void {
  server.registerTool(
    MEASURE_WEB_VITALS,
    {
      title: 'Measure LCP, CLS and INP of a preview build',
      description:
        'Loads a preview build three times in headless Chromium with the CPU slowed down through the Chrome DevTools ' +
        'Protocol, clicks its first buttons with real input events and returns the median LCP, CLS and INP. ' +
        'Good values: LCP <= 2500 ms, CLS <= 0.1, INP <= 200 ms. ' +
        `Allowed origins: ${previewOrigins.join(', ')}. Read-only.`,
      inputSchema: z.object({ url: z.string().max(2_000).describe(`Preview page, e.g. "${previewOrigins[0]}/"`) }),
      outputSchema: WebVitalsSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    ({ url }) => toToolResult(MEASURE_WEB_VITALS, () => measureWebVitals(url, previewOrigins)),
  );
}
