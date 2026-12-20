import { expect, mockApi, test } from './fixtures';

test.describe('app shell', () => {
  test('home loads with a clean console', async ({ page, consoleProblems }) => {
    await mockApi(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page).toHaveTitle('S3T Pulse');
    expect(consoleProblems).toEqual([]);
  });

  test('the first Tab reaches the skip link, which moves focus to <main>', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    // Route lazy (commit 14): chờ trang thật thay cho màn "Đang tải…" rồi mới bấm Tab.
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Bỏ qua tới nội dung chính' });
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main')).toBeFocused();
  });

  test('client-side navigation sets a page title and moves focus to <main>', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    await page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('link', { name: 'Man Dan FC Tracker' }).click();
    await expect(page).toHaveURL(/\/tracker$/);
    await expect(page).toHaveTitle(/Man Dan FC Crisis Tracker · S3T Pulse/);
    await expect(page.locator('#main')).toBeFocused();
    await expect(
      page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('link', { name: 'Man Dan FC Tracker' }),
    ).toHaveAttribute('aria-current', 'page');
  });

  test('dark theme is a pressed toggle and survives a reload', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    const toggle = page.getByRole('button', { name: 'Giao diện tối' });
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });
});

test.describe('mobile drawer (container query < 56rem)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('Menu toggles aria-expanded; Escape closes the drawer and returns focus', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    const menu = page.getByRole('button', { name: 'Menu' });
    const nav = page.getByRole('navigation', { name: 'Điều hướng chính' });

    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(nav).toBeHidden();

    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await expect(nav).toBeVisible();

    await nav.getByRole('link').first().focus();
    await page.keyboard.press('Escape');
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(menu).toBeFocused();
  });

  test('choosing a link closes the drawer', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('navigation', { name: 'Điều hướng chính' }).getByRole('link', { name: 'Petition' }).click();
    await expect(page).toHaveURL(/\/petition$/);
    await expect(page.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false');
  });
});