import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';

export const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const DEFAULT_TIMEOUT_MS = 15_000;
const SNAPSHOT_LIMIT = 4_000;
const NODES_PER_VIOLATION = 5;

export interface WcagViolation {
  id: string;
  impact: string;
  help: string;
  helpUrl: string;
  wcag: string[];
  nodes: Array<{ target: string; html: string }>;
}

export interface UnnamedControl {
  role: string;
  /** Dòng (1-based) trong ARIA snapshot. */
  line: number;
  text: string;
}

export interface WcagAuditResult {
  url: string;
  title: string;
  passed: boolean;
  violationCount: number;
  violations: WcagViolation[];
  unnamedControls: UnnamedControl[];
  ariaSnapshot: string;
}

/** Host được phép audit: chỉ máy local (chống SSRF), mở rộng bằng A11Y_ALLOWED_HOSTS=host1,host2. */
export function defaultAllowedHosts(): string[] {
  const extra = (process.env.A11Y_ALLOWED_HOSTS ?? '')
    .split(',')
    .map((host) => host.trim())
    .filter(Boolean);
  return ['localhost', '127.0.0.1', '[::1]', ...extra];
}

export function assertAllowedUrl(raw: string, allowedHosts: string[] = defaultAllowedHosts()): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`Invalid URL: ${raw}`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`Only http(s) URLs can be audited, got ${url.protocol}`);
  }
  if (!allowedHosts.includes(url.hostname)) {
    throw new Error(`Host not allowed: ${url.hostname} (allowed: ${allowedHosts.join(', ')})`);
  }
  return url;
}

// Control tương tác KHÔNG có accessible name trong ARIA snapshot của Playwright:
//   `- button "Đăng nhập"` -> có tên;  `- button` / `- button [disabled]` / `- link:` -> KHÔNG có tên.
const UNNAMED_CONTROL =
  /^\s*- (button|link|textbox|checkbox|radio|combobox|switch|slider|menuitem|tab|searchbox|spinbutton)(?: \[[^\]]*\])*:?\s*$/;

/** Hàm thuần: tìm control không tên từ ARIA snapshot (YAML của Playwright). */
export function parseUnnamedControls(snapshot: string): UnnamedControl[] {
  const result: UnnamedControl[] = [];
  snapshot.split('\n').forEach((text, index) => {
    const match = UNNAMED_CONTROL.exec(text);
    if (match?.[1]) result.push({ role: match[1], line: index + 1, text: text.trim() });
  });
  return result;
}

function truncate(text: string, limit: number): string {
  return text.length <= limit ? text : `${text.slice(0, limit)}\n… (truncated ${text.length - limit} chars)`;
}

/** Mở route bằng Chromium thật, đọc accessibility tree + chạy axe-core. */
export async function auditUrl(rawUrl: string, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<WcagAuditResult> {
  const target = assertAllowedUrl(rawUrl);

  const browser = await chromium.launch({
    // A11Y_BROWSER_CHANNEL=chrome: dùng Chrome đã cài thay vì Chromium của Playwright.
    channel: process.env.A11Y_BROWSER_CHANNEL || undefined,
    // Chỉ bật khi chạy Chrome bằng root trong container/CI.
    args: process.env.A11Y_BROWSER_NO_SANDBOX === 'true' ? ['--no-sandbox'] : [],
  });

  try {
    // @axe-core/playwright mở thêm trang phụ trong CÙNG context để gom kết quả (finishRun)
    // -> phải tạo context tường minh; browser.newPage() tạo context ngầm không mở thêm trang được.
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(target.href, { waitUntil: 'load', timeout: timeoutMs });

    const title = await page.title();
    const ariaSnapshot = await page.locator('body').ariaSnapshot({ timeout: timeoutMs });
    const axe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();

    const violations: WcagViolation[] = axe.violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact ?? 'unknown',
      help: violation.help,
      helpUrl: violation.helpUrl,
      wcag: violation.tags.filter((tag) => tag.startsWith('wcag')),
      nodes: violation.nodes.slice(0, NODES_PER_VIOLATION).map((node) => ({
        target: node.target.map(String).join(' '),
        html: node.html.slice(0, 200),
      })),
    }));
    const unnamedControls = parseUnnamedControls(ariaSnapshot);

    return {
      url: target.href,
      title,
      passed: violations.length === 0 && unnamedControls.length === 0,
      violationCount: violations.length,
      violations,
      unnamedControls,
      ariaSnapshot: truncate(ariaSnapshot, SNAPSHOT_LIMIT),
    };
  } finally {
    await browser.close();
  }
}