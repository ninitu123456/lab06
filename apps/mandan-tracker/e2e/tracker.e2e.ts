import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test, WCAG_TAGS } from './fixtures';

const standings = (page: Page) => page.getByRole('table', { name: /Giải vô địch sau vòng/ });
const history = (page: Page) => page.getByRole('table', { name: /mới nhất ở trên/ });

test.describe('crisis counter and standings', () => {
  test('crisis counter shows the current losing streak with a clean console', async ({ page, consoleProblems }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: /Crisis & Table Tracker/ })).toBeVisible();

    const hero = page.getByRole('region', { name: 'Chuỗi thua hiện tại của Man Dan FC' });
    await expect(hero).toContainText('5 trận thua liên tiếp');
    await expect(hero).toContainText('Khủng hoảng'); // mức độ có chữ, không chỉ có màu
    await expect(hero).toContainText('Dài nhất mùa này');
    expect(consoleProblems).toEqual([]);
  });

  // Streak-edge: số trên UI phải khớp với lịch sử trận đấu, và dừng đúng ở trận đầu tiên KHÔNG thua.
  test('losing streak ends exactly at the first match that is not a loss', async ({ page }) => {
    await page.goto('/');
    const rows = history(page).getByRole('row');
    for (let index = 1; index <= 5; index += 1) await expect(rows.nth(index)).toContainText('Thua');
    await expect(rows.nth(6)).toContainText('Hoà');
  });

  test('second-from-bottom delta shows position, movement and points gaps', async ({ page }) => {
    await page.goto('/');
    const cards = page.getByRole('region', { name: /Cuộc chiến trụ hạng sau vòng 16/ }).getByRole('listitem');
    await expect(cards).toHaveCount(4);
    await expect(cards.nth(0)).toContainText('9 / 10');
    await expect(cards.nth(0)).toContainText('Áp chót bảng');
    await expect(cards.nth(0)).toContainText('Tụt 1 bậc');
    await expect(cards.nth(1)).toContainText('Kém 1 điểm');
    await expect(cards.nth(1)).toContainText('Gò Vấp Athletic');
    await expect(cards.nth(2)).toContainText('Kém 5 điểm');
    await expect(cards.nth(3)).toContainText('Hơn 1 điểm');
  });

  test('standings mark Man Dan FC with aria-current and text, not colour alone', async ({ page }) => {
    await page.goto('/');
    const current = standings(page).locator('[aria-current="true"]');
    await expect(current).toHaveCount(1);
    await expect(current.getByRole('rowheader')).toContainText('Man Dan FC');
    await expect(current).toContainText('Đội nhà');
    await expect(current).toContainText('Áp chót');
    await expect(current).toContainText('Xuống hạng');
    await expect(current).toContainText('Tụt 1 bậc');
    // Đứng áp chót: đúng 1 đội ở dưới.
    await expect(standings(page).getByRole('row').nth(9)).toContainText('Man Dan FC');
    await expect(standings(page).getByRole('row')).toHaveCount(11);
  });
});

test.describe('fan reaction stories', () => {
  const strip = (page: Page) => page.getByRole('region', { name: 'Phản ứng của fan sau trận' });

  test('open, navigate and close with the keyboard, focus returns to the story', async ({ page }) => {
    await page.goto('/');
    const stories = strip(page).getByRole('button', { name: /Xem phản ứng của/ });
    await expect(stories).toHaveCount(7);
    const second = stories.nth(1);
    await second.focus();
    await page.keyboard.press('Enter');

    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('2 / 7');
    await page.keyboard.press('ArrowRight');
    await expect(dialog).toContainText('3 / 7');
    await page.keyboard.press('ArrowLeft');
    await expect(dialog).toContainText('2 / 7');

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(second).toBeFocused();
  });

  test('prev/next keep focus at both ends so the arrow keys still work', async ({ page }) => {
    await page.goto('/');
    await strip(page).getByRole('button', { name: /Xem phản ứng của/ }).first().click();
    const dialog = page.getByRole('dialog');
    const previous = dialog.getByRole('button', { name: /Trước/ });
    const next = dialog.getByRole('button', { name: /Sau/ });

    await expect(previous).toHaveAttribute('aria-disabled', 'true');
    await next.focus();
    for (let index = 0; index < 8; index += 1) await page.keyboard.press('Enter'); // nhiều hơn số story
    await expect(dialog).toContainText('7 / 7');
    await expect(next).toHaveAttribute('aria-disabled', 'true');
    await expect(next).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await expect(dialog).toContainText('6 / 7');
  });
});

test.describe('analysis by competition', () => {
  test('filter works with the keyboard only and leaves the crisis counter alone', async ({ page }) => {
    await page.goto('/');
    const all = page.getByRole('radio', { name: 'Tất cả' });
    await expect(all).toBeChecked();

    // Radio native: focus vào nhóm rồi dùng phím mũi tên để chuyển lựa chọn.
    await all.focus();
    await page.keyboard.press('ArrowRight'); // Giải vô địch
    await page.keyboard.press('ArrowRight'); // Cúp
    await expect(page.getByRole('radio', { name: 'Cúp' })).toBeChecked();

    await expect(history(page)).toContainText('3 trận, mới nhất ở trên');
    await expect(history(page).getByRole('row')).toHaveCount(4); // 1 dòng tiêu đề + 3 trận
    const stats = page.getByRole('region', { name: 'Thống kê chuỗi' });
    await expect(stats.getByRole('listitem').first()).toContainText('1 trận');
    await expect(page.getByRole('region', { name: /Chuỗi thua hiện tại/ })).toContainText('5 trận thua liên tiếp');
  });

  test('form guide is readable without colour (text names for each result)', async ({ page }) => {
    await page.goto('/');
    const items = page.getByRole('region', { name: /Phong độ/ }).getByRole('listitem');
    await expect(items).toHaveCount(5);
    for (const item of await items.all()) await expect(item).toContainText('Thua');
  });
});

test.describe('accessibility and layout', () => {
  test('no WCAG 2.2 A/AA violations on the page and inside the story dialog (axe-core)', async ({ page }) => {
    await page.goto('/');
    await expect(standings(page)).toBeVisible();
    const violations = async () =>
      (await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations.map((v) => `${v.id}: ${v.help}`);
    expect(await violations()).toEqual([]);

    await page.getByRole('button', { name: /Xem phản ứng của/ }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(await violations()).toEqual([]);
  });

  test('both tables sit in keyboard-focusable scroll regions', async ({ page }) => {
    await page.goto('/');
    for (const name of [/Giải vô địch sau vòng/, /20 trận/]) {
      const scroll = page.getByRole('region', { name });
      await scroll.focus();
      await expect(scroll).toBeFocused();
    }
  });

  test('does not overflow horizontally on a 360px phone', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    await expect(standings(page)).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test('?sentry-test shows the error fallback rendered by Sentry.ErrorBoundary', async ({ page }) => {
  await page.goto('/?sentry-test');
  await page.getByRole('button', { name: 'Gửi lỗi thử tới Sentry' }).click();
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Đã có lỗi xảy ra');
  await expect(alert.getByRole('button', { name: 'Tải lại trang' })).toBeVisible();
});
