import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { Page } from 'playwright';
import { z } from 'zod/v4';
import { withPreviewPage } from './browser.js';

/** Máy CI nhanh hơn điện thoại của người dùng: làm chậm CPU để vấn đề lộ ra. Cùng hệ số mobile của Lighthouse. */
const CPU_SLOWDOWN = 4;
const MAX_INTERACTIONS = 5;
const CLICK_TIMEOUT_MS = 1_000;

export const WebVitalsSchema = z.object({
  url: z.string(),
  runs: z.number().int(),
  cpu_slowdown: z.number(),
  /** Trung vị của các lần đo. null: trang không có gì để đo (ví dụ không có nút để bấm). */
  lcp_ms: z.number().nullable(),
  lcp_element: z.string().nullable(),
  cls: z.number().nullable(),
  inp_ms: z.number().nullable(),
  inp_element: z.string().nullable(),
  /** Số tương tác thật (click) trong mỗi lần đo. */
  interactions: z.number().int(),
});
export type WebVitals = z.infer<typeof WebVitalsSchema>;

const SampleSchema = z.object({
  LCP: z.object({ value: z.number(), target: z.string() }).optional(),
  CLS: z.object({ value: z.number(), target: z.string() }).optional(),
  INP: z.object({ value: z.number(), target: z.string() }).optional(),
});
type Sample = z.infer<typeof SampleSchema> & { interactions: number };

// Thư viện chính thức của Chrome, tính LCP, CLS, INP đúng định nghĩa thay vì tự cộng entry.
const libraryPath = path.join(
  path.dirname(createRequire(import.meta.url).resolve('web-vitals')),
  'web-vitals.attribution.iife.js',
);
const COLLECTOR = `${readFileSync(libraryPath, 'utf8')}
globalThis.__vitals = {};
{
  const targets = { LCP: 'target', CLS: 'largestShiftTarget', INP: 'interactionTarget' };
  const save = (metric) => {
    globalThis.__vitals[metric.name] = { value: metric.value, target: metric.attribution[targets[metric.name]] ?? '' };
  };
  webVitals.onLCP(save, { reportAllChanges: true });
  webVitals.onCLS(save, { reportAllChanges: true });
  webVitals.onINP(save, { reportAllChanges: true, durationThreshold: 16 });
}`;

/** Chờ khung hình kế tiếp được vẽ xong, để Event Timing kịp ghi lại tương tác vừa rồi. */
const nextPaint = (page: Page) =>
  page.evaluate('new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 50)))');

/** Bấm vài nút đầu tiên bằng sự kiện chuột thật (CDP Input), không phải element.click(). */
async function interact(page: Page): Promise<number> {
  // Nút chuyển trang sẽ xoá hết số đo: giữ trang lại, cú bấm vẫn được tính là một tương tác.
  await page.route('**/*', (route) =>
    route.request().isNavigationRequest() && route.request().frame() === page.mainFrame()
      ? route.abort('aborted')
      : route.fallback(),
  );
  const buttons = page.locator('button:visible:enabled');
  const count = Math.min(await buttons.count(), MAX_INTERACTIONS);
  let done = 0;
  for (let index = 0; index < count; index += 1) {
    const clicked = await buttons
      .nth(index)
      .click({ timeout: CLICK_TIMEOUT_MS, noWaitAfter: true })
      .then(
        () => true,
        () => false, // nút bị che hoặc vừa biến mất: thử nút kế tiếp
      );
    if (!clicked) continue;
    await nextPaint(page);
    await page.keyboard.press('Escape'); // nút vừa bấm có thể đã mở hộp thoại che các nút còn lại
    done += 1;
  }
  return done;
}

const median = (values: number[]): number | null => {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? null;
};

/** Phần tử được nhắc tới nhiều nhất qua các lần đo. */
function mostCommon(values: string[]): string | null {
  const counts = new Map<string, number>();
  for (const value of values.filter(Boolean)) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].toSorted((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

export async function measureWebVitals(
  rawUrl: string,
  allowedOrigins: readonly string[],
  runs = 3,
): Promise<WebVitals> {
  const samples: Sample[] = [];
  // Lần lượt, không song song: các trang tranh CPU sẽ làm sai số đo.
  for (let run = 0; run < runs; run += 1) {
    samples.push(
      await withPreviewPage(
        rawUrl,
        allowedOrigins,
        async (page) => {
          await nextPaint(page);
          const interactions = await interact(page);
          return { ...SampleSchema.parse(await page.evaluate('globalThis.__vitals ?? {}')), interactions };
        },
        async (page) => {
          const devtools = await page.context().newCDPSession(page);
          await devtools.send('Emulation.setCPUThrottlingRate', { rate: CPU_SLOWDOWN });
          await page.addInitScript(COLLECTOR);
        },
      ),
    );
  }

  const collect = (name: 'LCP' | 'CLS' | 'INP') => samples.flatMap((sample) => sample[name] ?? []);
  const value = (name: 'LCP' | 'CLS' | 'INP') => median(collect(name).map((item) => item.value));
  const element = (name: 'LCP' | 'INP') => mostCommon(collect(name).map((item) => item.target));
  const round = (number: number | null, digits: number) => (number === null ? null : Number(number.toFixed(digits)));
  return {
    url: new URL(rawUrl).href,
    runs,
    cpu_slowdown: CPU_SLOWDOWN,
    lcp_ms: round(value('LCP'), 0),
    lcp_element: element('LCP'),
    cls: round(value('CLS'), 3),
    inp_ms: round(value('INP'), 0),
    inp_element: element('INP'),
    interactions: median(samples.map((sample) => sample.interactions)) ?? 0,
  };
}
