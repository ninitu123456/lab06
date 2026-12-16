import type { Locator, Page } from '@playwright/test';
import { expect, STORIES, test } from './fixtures';
import { createGate, mockFirebaseAuth, signIn, USER } from './posting.helpers';

const FOCUSABLE = 'button:enabled, a[href], input:enabled, textarea:enabled, select:enabled, [tabindex="0"]';

/** Tên phần tử đang giữ focus, hoặc null khi focus đã ra khỏi nội dung trang. */
const focused = (page: Page) =>
  page.evaluate(() => {
    const element = document.activeElement;
    if (!element || element === document.body || element.tagName === 'DIALOG') return null;
    const style = getComputedStyle(element);
    const box = element.getBoundingClientRect();
    return {
      name: element.getAttribute('aria-label') ?? element.getAttribute('name') ?? element.textContent,
      ring: style.outlineStyle === 'none' ? 0 : Number.parseFloat(style.outlineWidth),
      onScreen: box.bottom > 0 && box.top < window.innerHeight,
    };
  });

/** Bấm phím cho tới khi focus ra khỏi `scope`; trả về tên các phần tử đã đi qua. */
async function walk(page: Page, key: 'Tab' | 'Shift+Tab', limit: number): Promise<(string | null)[]> {
  const names: (string | null)[] = [];
  for (let step = 0; step <= limit; step += 1) {
    await page.keyboard.press(key);
    const current = await focused(page);
    if (!current) return names;
    expect(current, `focus ring on ${current.name}`).toMatchObject({ ring: 3, onScreen: true });
    names.push(current.name);
  }
  throw new Error(`Focus never left after ${limit} presses of ${key}: ${names.join(' > ')}`);
}

const namesIn = (scope: Locator) =>
  scope
    .locator(FOCUSABLE)
    .evaluateAll((elements) =>
      elements
        .filter((element) => element.checkVisibility())
        .map((element) => element.getAttribute('aria-label') ?? element.getAttribute('name') ?? element.textContent),
    );

test.describe('Keyboard: no traps, visible focus', () => {
  test('Tab visits every control of the page once, in order, and leaves; Shift+Tab goes back', async ({ page }) => {
    await mockFirebaseAuth(page);
    await page.goto('/');
    await signIn(page);
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    await page.reload(); // điểm bắt đầu của Tab trở về đầu trang
    await expect(page.getByText(`Xin chào, ${USER.displayName}`)).toBeVisible();
    await expect(page.getByRole('article').first()).toBeVisible();

    const expected = await namesIn(page.locator('body'));
    expect(expected.length).toBeGreaterThan(8);
    expect(await walk(page, 'Tab', expected.length)).toEqual(expected);
    expect(await walk(page, 'Shift+Tab', expected.length)).toEqual(expected.toReversed());
  });

  for (const { name, open } of [
    { name: 'sign-up', open: (page: Page) => page.getByRole('button', { name: 'Đăng ký' }) },
    { name: 'story', open: (page: Page) => page.getByRole('button', { name: `Xem story của ${STORIES[0]!.username}` }) },
  ]) {
    test(`the ${name} dialog keeps focus inside while open, and Esc returns it to the opener`, async ({ page }) => {
      await page.goto('/');
      const opener = open(page);
      await opener.focus();
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();

      const expected = await namesIn(dialog);
      // showModal() đã đặt focus vào phần tử đầu tiên.
      expect((await focused(page))?.name).toBe(expected[0]);
      // Một vòng xuôi rồi một vòng ngược: không có phần tử nào của trang phía sau, không kẹt ở ô nào.
      expect(await walk(page, 'Tab', expected.length)).toEqual(expected.slice(1));
      expect(await walk(page, 'Tab', expected.length)).toEqual(expected);
      expect(await walk(page, 'Shift+Tab', expected.length)).toEqual(expected.toReversed());

      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(opener).toBeFocused();
    });
  }

  test('focus is never dropped while signing in, after signing in, and after signing out', async ({ page }) => {
    const gate = createGate();
    await mockFirebaseAuth(page);
    await page.route(/accounts:signInWithPassword/, async (route) => {
      await gate.wait;
      await route.fallback();
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Đăng nhập' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Email').fill(USER.email);
    await dialog.getByLabel('Mật khẩu').fill('e2e-password');
    await page.keyboard.press('Tab'); // Huỷ
    await page.keyboard.press('Tab'); // Đăng nhập
    await page.keyboard.press('Enter');

    const submit = dialog.getByRole('button', { name: 'Đang xử lý…' });
    await expect(submit).toBeFocused();
    await expect(submit).toHaveAttribute('aria-disabled', 'true');
    gate.open();

    // Nút vừa bấm biến mất: focus về đầu trang thay vì rơi ra <body>.
    const title = page.getByRole('heading', { level: 1 });
    await expect(page.getByText(`Xin chào, ${USER.displayName}`)).toBeVisible();
    await expect(title).toBeFocused();

    await page.getByRole('button', { name: 'Đăng xuất' }).press('Enter');
    await expect(page.getByRole('button', { name: 'Đăng nhập' })).toBeVisible();
    await expect(title).toBeFocused();
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`the focus ring has at least 3:1 contrast in the ${colorScheme} theme (WCAG 1.4.11)`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto('/');
      const ratios = await page.evaluate(() => {
        const probe = document.createElement('div');
        document.body.append(probe);
        const luminance = (token: string) => {
          probe.style.color = `var(${token})`;
          const channels = getComputedStyle(probe).color.match(/\d+/g)!.slice(0, 3).map(Number);
          const [r, g, b] = channels.map((value) => {
            const scaled = value / 255;
            return scaled <= 0.04045 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
        };
        const ring = luminance('--focus-ring');
        return ['--bg', '--surface', '--danger-surface'].map((token) => {
          const other = luminance(token);
          return { token, ratio: (Math.max(ring, other) + 0.05) / (Math.min(ring, other) + 0.05) };
        });
      });
      expect(ratios.filter(({ ratio }) => ratio < 3)).toEqual([]);
    });
  }
});
