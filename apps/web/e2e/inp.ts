import { expect, type Page } from '@playwright/test';
import { serveCaptions } from './captionServer';

export interface InpRun {
  /** Nơi đặt state của phần stream: trong component nhỏ (như app), hay ở component cha của cả bảng tin. */
  state: 'isolated' | 'feed';
  batching: 'none' | 'frame';
}

export interface InpResult extends InpRun {
  pieces: number;
  commits: number;
  keystrokes: number;
  inpMs: number;
  medianMs: number;
}

const MS_PER_PIECE = 5;
const KEYSTROKES = 30;
/** Cùng hệ số máy di động của Lighthouse. */
const CPU_SLOWDOWN = 4;

/**
 * Gõ phím thật trong lúc chữ đang stream về qua HTTP, đo bằng Event Timing của Chrome.
 * INP là tương tác chậm nhất: theo định nghĩa của web-vitals khi có dưới 50 tương tác.
 */
export async function measureInp(page: Page, { state, batching }: InpRun): Promise<InpResult> {
  let pieces = 0;
  const server = await serveCaptions(page, async ({ write, closedByClient }) => {
    const startedAt = performance.now();
    // Chữ chạy liên tục cho tới khi trang đóng, để mọi phím đều được gõ trong lúc đang stream.
    for (; !closedByClient(); pieces += 1) {
      write(`đoạn ${pieces} `);
      // setTimeout trên Windows chỉ chính xác tới khoảng 15 ms, nên chờ bằng setImmediate.
      while (performance.now() < startedAt + (pieces + 1) * MS_PER_PIECE) {
        await new Promise((resolve) => setImmediate(resolve));
      }
    }
  });
  try {
    await page.goto(`/e2e/inp/index.html?state=${state}&batching=${batching}`);
    const devtools = await page.context().newCDPSession(page);
    await devtools.send('Emulation.setCPUThrottlingRate', { rate: CPU_SLOWDOWN });
    await page.getByRole('button', { name: 'Gợi ý mô tả bằng AI' }).click();
    await expect(page.getByText(/đoạn 5 /)).toBeVisible();

    // Chỉ đo các phím gõ sau khi chữ đã bắt đầu chạy, không tính cú bấm nút.
    await page.evaluate(() => {
      const slowest = new Map<number, number>();
      Object.assign(globalThis, { slowest });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as PerformanceEventTiming[]) {
          if (!entry.interactionId) continue;
          slowest.set(entry.interactionId, Math.max(entry.duration, slowest.get(entry.interactionId) ?? 0));
        }
      }).observe({ type: 'event', durationThreshold: 16 } as PerformanceObserverInit);
    });
    await page.locator('#typing').focus();
    for (let key = 0; key < KEYSTROKES; key += 1) {
      await page.keyboard.press('a');
      await page.waitForTimeout(60);
    }
    await expect(page.locator('#typing')).toHaveValue('a'.repeat(KEYSTROKES));
    await expect(page.getByText('AI đang viết gợi ý…')).toBeVisible();
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 100))));

    const { durations, commits } = await page.evaluate(() => ({
      durations: [...(globalThis as unknown as { slowest: Map<number, number> }).slowest.values()],
      commits: globalThis.commits,
    }));
    // Event Timing không ghi các tương tác nhanh hơn 16 ms.
    const all = [...durations, ...Array<number>(Math.max(0, KEYSTROKES - durations.length)).fill(16)].toSorted((a, b) => a - b);
    return {
      state,
      batching,
      pieces,
      commits,
      keystrokes: KEYSTROKES,
      inpMs: all.at(-1) ?? 0,
      medianMs: all[Math.floor(all.length / 2)] ?? 0,
    };
  } finally {
    server.close();
  }
}
