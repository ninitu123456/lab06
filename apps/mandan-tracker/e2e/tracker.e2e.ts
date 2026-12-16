import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

test.describe('Man Dan FC Streak Tracker', () => {
  test('shows the current streak with zero console errors', async ({ page, consoleErrors }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: /Streak Tracker/ })).toBeVisible();

    const hero = page.getByRole('region', { name: /Chuỗi hiện tại/ });
    await expect(hero).toContainText('4');
    await expect(hero).toContainText('trận thắng liên tiếp');
    expect(consoleErrors).toEqual([]);
  });

  test('has no WCAG 2.2 A/AA violations (axe-core)', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('table')).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });

  test('competition filter works with the keyboard only', async ({ page }) => {
    await page.goto('/');
    const all = page.getByRole('radio', { name: 'Tất cả' });
    await expect(all).toBeChecked();

    // Radio native: focus vào nhóm rồi dùng phím mũi tên để chuyển lựa chọn.
    await all.focus();
    await page.keyboard.press('ArrowRight'); // Giải vô địch
    await page.keyboard.press('ArrowRight'); // Cúp
    await expect(page.getByRole('radio', { name: 'Cúp' })).toBeChecked();

    await expect(page.getByRole('table')).toContainText('3 trận, mới nhất ở trên');
    await expect(page.getByRole('table').getByRole('row')).toHaveCount(4); // 1 dòng tiêu đề + 3 trận
    await expect(page.getByRole('region', { name: /Chuỗi hiện tại/ })).toContainText('trận hoà');
  });

  test('form guide is readable without colour (text names for each result)', async ({ page }) => {
    await page.goto('/');
    const items = page.getByRole('region', { name: /Phong độ/ }).getByRole('listitem');
    await expect(items).toHaveCount(5);
    await expect(items.first()).toContainText('Thắng');
    await expect(items.last()).toContainText('Thua');
  });

  test('match history table has a caption and a keyboard-focusable scroll region', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('table')).toContainText('20 trận, mới nhất ở trên');
    await expect(page.getByRole('columnheader', { name: 'Kết quả' })).toBeVisible();

    const scroll = page.getByRole('region', { name: /20 trận/ });
    await scroll.focus();
    await expect(scroll).toBeFocused();
  });

  test('does not overflow horizontally on a 360px phone', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('?sentry-test shows the error fallback rendered by Sentry.ErrorBoundary', async ({ page }) => {
    await page.goto('/?sentry-test');
    await page.getByRole('button', { name: 'Gửi lỗi thử tới Sentry' }).click();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('Đã có lỗi xảy ra');
    await expect(alert.getByRole('button', { name: 'Tải lại trang' })).toBeVisible();
  });
});