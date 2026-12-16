import AxeBuilder from '@axe-core/playwright';
import { expect, POSTS, STORIES, test } from './fixtures';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

test.describe('Stories 24h (HW1)', () => {
  test('renders one keyboard-focusable button per active story', async ({ page, consoleErrors }) => {
    await page.goto('/');
    for (const story of STORIES) {
      await expect(page.getByRole('button', { name: `Xem story của ${story.username}` })).toBeVisible();
    }
    expect(consoleErrors).toEqual([]);
  });

  test('viewer opens with Enter, has no WCAG violations, ←/→ navigate, Esc closes and restores focus', async ({
    page,
    consoleErrors,
  }) => {
    await page.goto('/');
    const first = STORIES[0]!;
    const second = STORIES[1]!;

    const opener = page.getByRole('button', { name: `Xem story của ${first.username}` });
    await opener.focus();
    await page.keyboard.press('Enter');

    const firstDialog = page.getByRole('dialog', { name: `Story của ${first.username}` });
    await expect(firstDialog).toBeVisible();
    await expect(firstDialog).toContainText(`1 / ${STORIES.length}`);

    const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);

    await page.keyboard.press('ArrowRight');
    const secondDialog = page.getByRole('dialog', { name: `Story của ${second.username}` });
    await expect(secondDialog).toBeVisible();
    await expect(secondDialog.getByRole('button', { name: 'Story sau →' })).toBeDisabled();

    await page.keyboard.press('ArrowLeft');
    await expect(firstDialog).toBeVisible();
    await expect(firstDialog.getByRole('button', { name: '← Story trước' })).toBeDisabled();

    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(opener).toBeFocused();
    expect(consoleErrors).toEqual([]);
  });

  test('expired stories are not shown', async ({ page }) => {
    const alive = STORIES[0]!;
    const expired = { ...STORIES[1]!, expiresAt: '2020-01-01T00:00:00.000Z' };
    // Route đăng ký sau được ưu tiên hơn route mặc định của fixture.
    await page.route('**/api/v2/stories', (route) => route.fulfill({ json: [alive, expired] }));

    await page.goto('/');
    await expect(page.getByRole('button', { name: `Xem story của ${alive.username}` })).toBeVisible();
    await expect(page.getByRole('button', { name: `Xem story của ${expired.username}` })).toHaveCount(0);
  });

  test('shows an empty state when there are no stories', async ({ page }) => {
    await page.route('**/api/v2/stories', (route) => route.fulfill({ json: [] }));
    await page.goto('/');
    await expect(page.getByText('Chưa có story nào trong 24 giờ qua.')).toBeVisible();
  });
});

test.describe('EvidencePostCard (HW1 contract)', () => {
  test('serves responsive Cloudinary images with intrinsic size (no layout shift)', async ({ page }) => {
    await page.goto('/');
    const card = page.getByRole('article', { name: POSTS[0]!.username });
    const image = card.getByRole('img');

    await expect(image).toHaveAttribute('srcset', /f_auto,q_auto,c_limit,w_320\/.* 320w/);
    await expect(image).toHaveAttribute('width', '640');
    await expect(image).toHaveAttribute('height', '420');
    await expect(image).toHaveAttribute('alt', `Ảnh bằng chứng: ${POSTS[0]!.caption}`);
  });
});