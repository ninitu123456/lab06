import { expect, POSTS, test } from './fixtures';

test.describe('Evidence feed', () => {
  test('renders posts from the API with zero console errors', async ({ page, consoleErrors }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'S3T Evidence Feed' })).toBeVisible();
    await expect(page.getByRole('main')).toBeVisible();

    const cards = page.getByRole('article');
    await expect(cards).toHaveCount(POSTS.length);
    await expect(cards.first()).toContainText(POSTS[0]!.caption);
    expect(consoleErrors).toEqual([]);
  });

  test('like/verify toggles are real buttons operable by keyboard (aria-pressed)', async ({ page }) => {
    await page.goto('/');
    const like = page.getByRole('button', { name: `Thích bài của ${POSTS[0]!.username}` });
    await expect(like).toHaveAttribute('aria-pressed', 'false');

    await like.focus();
    await page.keyboard.press('Space');
    const unlike = page.getByRole('button', { name: `Bỏ thích bài của ${POSTS[0]!.username}` });
    await expect(unlike).toHaveAttribute('aria-pressed', 'true');

    await page.keyboard.press('Enter');
    await expect(like).toHaveAttribute('aria-pressed', 'false');
  });
});