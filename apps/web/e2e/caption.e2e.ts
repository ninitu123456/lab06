import type { Page } from '@playwright/test';
import { serveCaptions, type CaptionReply } from './captionServer';
import { expect, test } from './fixtures';
import { mockFirebaseAuth, signIn } from './posting.helpers';

const DRAFT = 'trận chung kết, khán đài B, lúc mở cổng';

async function openComposer(page: Page) {
  await mockFirebaseAuth(page);
  await page.goto('/');
  await signIn(page);
  const form = page.locator('form', { hasText: 'Đăng bằng chứng mới' });
  return {
    form,
    caption: form.getByLabel('Mô tả'),
    ask: form.getByRole('button', { name: 'Gợi ý mô tả bằng AI' }),
    stop: form.getByRole('button', { name: 'Dừng viết' }),
    accept: form.getByRole('button', { name: 'Dùng gợi ý này' }),
  };
}

test.describe('AI caption suggestion (Bonus A4)', () => {
  let reply: CaptionReply | undefined;
  let close = () => {};
  test.beforeEach(async ({ page }) => {
    reply = undefined;
    ({ close } = await serveCaptions(page, (started) => {
      reply = started;
    }));
  });
  test.afterEach(() => close());

  test('shows the text while it is written, then fills the caption only when accepted', async ({ page, consoleErrors }) => {
    const { form, caption, ask, stop, accept } = await openComposer(page);
    await caption.fill(DRAFT);
    await ask.focus();
    await page.keyboard.press('Enter');
    await expect(form.getByRole('status')).toHaveText('AI đang viết gợi ý…');
    await expect(stop).toBeFocused();

    await expect.poll(() => reply !== undefined).toBe(true);
    reply!.write('Khán đài B ');
    await expect(form.getByText('Khán đài B')).toBeVisible(); // server chưa kết thúc
    await expect(accept).toHaveCount(0);
    reply!.write('lúc mở cổng trước trận chung kết.');
    reply!.end();

    await expect(form.getByRole('status')).toContainText('Đã viết xong gợi ý');
    await expect(caption).toHaveValue(DRAFT);
    await accept.click();
    await expect(caption).toHaveValue('Khán đài B lúc mở cổng trước trận chung kết.');
    await expect(caption).toBeFocused();
    expect(consoleErrors).toEqual([]);
  });

  test('Stop ends the request on the server and keeps the draft', async ({ page }) => {
    const { form, caption, ask, stop } = await openComposer(page);
    await caption.fill(DRAFT);
    await ask.click();
    await expect.poll(() => reply !== undefined).toBe(true);
    reply!.write('Khán đài B ');
    await expect(form.getByText('Khán đài B')).toBeVisible();
    await stop.click();
    await expect(ask).toBeFocused();
    await expect(form.getByText('Khán đài B')).toHaveCount(0);
    await expect.poll(() => reply!.closedByClient()).toBe(true);
    await expect(caption).toHaveValue(DRAFT);
  });

  test('half a sentence is never offered when the connection breaks', async ({ page }) => {
    const { form, caption, ask, accept } = await openComposer(page);
    await caption.fill(DRAFT);
    await ask.click();
    await expect.poll(() => reply !== undefined).toBe(true);
    reply!.write('Khán đài B không hề');
    await expect(form.getByText('Khán đài B không hề')).toBeVisible();
    reply!.breakOff();
    await expect(form.getByRole('alert')).toContainText('Mất kết nối');
    await expect(form.getByText('Khán đài B không hề')).toHaveCount(0);
    await expect(accept).toHaveCount(0);
  });

  test('a draft that is too short is refused without a request', async ({ page }) => {
    const { form, caption, ask } = await openComposer(page);
    await caption.fill('ngắn');
    await ask.click();
    await expect(form.getByRole('alert')).toContainText('ít nhất 10 ký tự');
    expect(reply).toBeUndefined();
  });

  test('explains that suggestions are off when the server has no API key', async ({ page }) => {
    await page.route('**/api/v2/captions/suggest', (route) => route.fulfill({ status: 503, json: { error: 'x' } }));
    const { form, caption, ask } = await openComposer(page);
    await caption.fill(DRAFT);
    await ask.click();
    await expect(form.getByRole('alert')).toContainText('Tính năng gợi ý đang tắt');
  });
});
