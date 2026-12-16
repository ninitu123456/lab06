import { chromium, type Page } from 'playwright';

const NAVIGATION_TIMEOUT_MS = 20_000;
/** Trang preview không có API phía sau nên có thể thử lại mãi: chờ mạng yên tối đa chừng này. */
const SETTLE_TIMEOUT_MS = 5_000;

export function assertPreviewUrl(raw: string, allowedOrigins: readonly string[]): URL {
  const url = URL.canParse(raw) ? new URL(raw) : undefined;
  // `user:pass@` không làm đổi origin nên phải chặn riêng.
  if (!url || !allowedOrigins.includes(url.origin) || url.username || url.password) {
    throw new Error(`URL is not an allowed preview. Use one of: ${allowedOrigins.join(', ')}`);
  }
  return url;
}

/**
 * Mở một trang preview trong context mới (không cookie, không cache) rồi chạy `use`.
 * Code trên trang là của PR nên không tin được: mọi request ra ngoài các preview đều bị chặn,
 * trang không gửi được gì đi và cũng không dò được dịch vụ khác trên máy.
 */
export async function withPreviewPage<T>(
  rawUrl: string,
  allowedOrigins: readonly string[],
  use: (page: Page, url: URL) => Promise<T>,
  beforeLoad?: (page: Page) => Promise<void>,
): Promise<T> {
  const url = assertPreviewUrl(rawUrl, allowedOrigins);
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      serviceWorkers: 'block', // request đi qua service worker sẽ né được route bên dưới
    });
    await context.route('**/*', (route) =>
      allowedOrigins.includes(new URL(route.request().url()).origin) ? route.continue() : route.abort('blockedbyclient'),
    );
    await context.routeWebSocket(/.*/, (socket) => socket.close());
    const page = await context.newPage();
    // Hộp thoại (alert, confirm) làm trang đứng chờ người bấm.
    page.on('dialog', (dialog) => void dialog.dismiss().catch(() => {}));
    await beforeLoad?.(page);

    const response = await page.goto(url.href, { waitUntil: 'load', timeout: NAVIGATION_TIMEOUT_MS });
    if (!response?.ok()) throw new Error(`Preview answered HTTP ${response?.status() ?? 'nothing'}`);
    await page.waitForLoadState('networkidle', { timeout: SETTLE_TIMEOUT_MS }).catch(() => {});
    return await use(page, url);
  } finally {
    await browser.close();
  }
}
