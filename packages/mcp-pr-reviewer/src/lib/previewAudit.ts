import AxeBuilder from '@axe-core/playwright';
import { z } from 'zod/v4';
import { withPreviewPage } from './browser.js';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const MAX_NODES = 5;
const MAX_HTML = 200;
const MAX_SNAPSHOT = 6_000;

export const PreviewAuditSchema = z.object({
  url: z.string(),
  title: z.string(),
  violations: z.array(
    z.object({
      rule: z.string(),
      impact: z.string(),
      help: z.string(),
      wcag: z.array(z.string()),
      /** Tổng số phần tử vi phạm; `nodes` chỉ liệt kê vài phần tử đầu. */
      node_count: z.number().int(),
      nodes: z.array(z.object({ target: z.string(), html: z.string() })),
    }),
  ),
  /** Nút, link, ô nhập không có tên khả dụng trong accessibility tree. */
  unnamed_controls: z.array(z.object({ role: z.string(), line: z.number().int() })),
  aria_snapshot: z.string(),
});
export type PreviewAudit = z.infer<typeof PreviewAuditSchema>;

const UNNAMED_CONTROL =
  /^\s*- (button|link|textbox|checkbox|radio|combobox|switch|slider|menuitem|tab|searchbox|spinbutton)(?: \[[^\]]*\])*:?\s*$/;

/** `- button "Đăng nhập"` có tên; `- button`, `- button [disabled]`, `- link:` thì không. */
export function findUnnamedControls(snapshot: string): PreviewAudit['unnamed_controls'] {
  return snapshot.split('\n').flatMap((text, index) => {
    const role = UNNAMED_CONTROL.exec(text)?.[1];
    return role ? [{ role, line: index + 1 }] : [];
  });
}

export function auditPreview(rawUrl: string, allowedOrigins: readonly string[]): Promise<PreviewAudit> {
  return withPreviewPage(rawUrl, allowedOrigins, async (page, url) => {
    const snapshot = await page.locator('body').ariaSnapshot();
    const axe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    return {
      url: url.href,
      title: await page.title(),
      violations: axe.violations.map(({ id, impact, help, tags, nodes }) => ({
        rule: id,
        impact: impact ?? 'unknown',
        help,
        wcag: tags.filter((tag) => /^wcag\d{3,}$/.test(tag)),
        node_count: nodes.length,
        nodes: nodes.slice(0, MAX_NODES).map((node) => ({
          target: node.target.map(String).join(' '),
          html: node.html.slice(0, MAX_HTML),
        })),
      })),
      unnamed_controls: findUnnamedControls(snapshot),
      aria_snapshot: snapshot.length > MAX_SNAPSHOT ? `${snapshot.slice(0, MAX_SNAPSHOT)}\n… (truncated)` : snapshot,
    };
  });
}
