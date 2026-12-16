import { background, DARK, LIGHT } from './axe';
import { expect, test } from './fixtures';

test.describe('Theme switch', () => {
  test('remembers the choice across reloads and applies it before the app starts', async ({ page, consoleErrors }) => {
    await page.goto('/');
    const toggle = page.getByRole('button', { name: 'Giao diện tối' });
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(await background(page)).toBe(DARK);

    // Chặn React: nền vẫn phải tối, nghĩa là không có lúc nào chớp sáng.
    await page.route('**/src/main.tsx', (route) => route.abort());
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.unroute('**/src/main.tsx');

    await page.reload();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(await background(page)).toBe(DARK);
    expect(consoleErrors).toEqual([]);
  });

  test('follows the system until the user chooses, and again after switching back', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    const toggle = page.getByRole('button', { name: 'Giao diện tối' });
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');

    await toggle.click(); // chọn sáng dù hệ thống đang tối
    expect(await background(page)).toBe(LIGHT);
    await toggle.click(); // quay lại giống hệ thống
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(await background(page)).toBe(LIGHT);
  });
});
