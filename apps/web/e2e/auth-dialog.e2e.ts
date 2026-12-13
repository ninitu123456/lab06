import { expect, test } from './fixtures';

test.describe('Accessible auth dialog', () => {
  test('opens as a labelled modal, validates with Zod and closes with Escape', async ({ page, consoleErrors }) => {
    await page.goto('/');
    const trigger = page.getByRole('button', { name: 'Đăng ký' });
    await trigger.click();

    const dialog = page.getByRole('dialog', { name: 'Đăng ký' });
    await expect(dialog).toBeVisible();

    // <label htmlFor={useId()}> -> mọi ô nhập đều tìm được bằng accessible name.
    const email = dialog.getByLabel('Email');
    await expect(dialog.getByLabel('Username')).toBeVisible();
    await expect(email).toBeVisible();
    await expect(dialog.getByLabel('Mật khẩu')).toBeVisible();

    // Submit rỗng -> lỗi Zod hiển thị, ô bị đánh dấu aria-invalid, KHÔNG gọi Firebase.
    await dialog.getByRole('button', { name: 'Đăng ký' }).click();
    await expect(email).toHaveAttribute('aria-invalid', 'true');
    await expect(dialog.getByText('Email không hợp lệ')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    expect(consoleErrors).toEqual([]);
  });
});