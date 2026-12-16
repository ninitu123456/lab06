import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

export async function runAxe(page: Page) {
  const { violations, passes } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return {
    violations: violations.flatMap((rule) =>
      rule.nodes.map((node) => `${rule.id}: ${node.target.join(' ')} ${node.any[0]?.message ?? rule.help}`),
    ),
    /** Số phần tử chữ đã được axe tính tương phản: 0 nghĩa là chưa kiểm tra gì. */
    contrastChecked: passes.find((rule) => rule.id === 'color-contrast')?.nodes.length ?? 0,
  };
}

export async function expectNoViolations(page: Page) {
  const { violations, contrastChecked } = await runAxe(page);
  expect(violations).toEqual([]);
  expect(contrastChecked).toBeGreaterThan(0);
}

/** Nền trang (token --bg) ở từng theme: chắc chắn đang kiểm tra đúng theme. */
export const LIGHT = 'rgb(244, 244, 245)';
export const DARK = 'rgb(9, 9, 11)';
export const background = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
