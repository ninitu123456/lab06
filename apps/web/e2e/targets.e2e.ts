import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { SCREENS } from './screens';

const MIN_TARGET_PX = 44;

/** Mọi phần tử bấm được đang hiện trên màn hình, cùng kích thước thật sau khi dàn trang. */
const measureTargets = (page: Page) =>
  page.locator('button, a[href], input, textarea, select, summary, [role="button"]').evaluateAll((elements) =>
    elements
      .filter((element) => element.checkVisibility())
      .map((element) => {
        const { width, height } = element.getBoundingClientRect();
        const name = element.getAttribute('aria-label') ?? (element.textContent || element.getAttribute('name') || '');
        return { name: `${element.tagName.toLowerCase()} "${name.trim()}"`, width, height };
      }),
  );

for (const width of [320, 1280]) {
  test.describe(`Touch targets at ${width}px`, () => {
    test.use({ viewport: { width, height: 800 } });
    for (const screen of SCREENS) {
      test(`${screen.name}: every target is at least 44x44 and nothing scrolls sideways`, async ({ page }) => {
        await screen.open(page);
        const targets = await measureTargets(page);
        expect(targets.length).toBeGreaterThan(3);
        expect(targets.filter((target) => target.width < MIN_TARGET_PX || target.height < MIN_TARGET_PX)).toEqual([]);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(0);
      });
    }
  });
}
