import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, isolateNetwork, POSTS, test } from './fixtures';
import {
  createGate,
  IMAGE_FILE,
  mockCreate,
  mockFirebaseAuth,
  mockPusher,
  mockUpload,
  signIn,
} from './posting.helpers';
import { SAVE_TIMEOUT_MS } from '../src/lib/sendPost';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const CAPTION = 'Bằng chứng lúc mất mạng';

const composer = (page: Page) => page.locator('form', { hasText: 'Đăng bằng chứng mới' });
const card = (page: Page) => page.getByRole('article').filter({ hasText: CAPTION });

async function fillAndSubmit(page: Page) {
  const form = composer(page);
  await form.getByLabel('Mô tả').fill(CAPTION);
  await form.getByLabel(/^Ảnh/).setInputFiles(IMAGE_FILE);
  await form.getByRole('button', { name: 'Đăng bài' }).click();
}

async function expectNoAxeViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

test.describe('Offline queue UI (Bonus A1)', () => {
  test.beforeEach(async ({ page }) => {
    await mockFirebaseAuth(page);
    await mockUpload(page);
  });

  test('a post made offline shows the pending sync badge and can be discarded', async ({ page, context }) => {
    const { bodies } = await mockCreate(page, 'posts');
    await page.goto('/');
    await signIn(page);
    await context.setOffline(true);
    await fillAndSubmit(page);

    await expect(page.getByText('Đang chờ đồng bộ')).toBeVisible();
    await expect(card(page)).toHaveCount(1);
    await expect(composer(page).getByLabel('Mô tả')).toHaveValue('');
    await expectNoAxeViolations(page);

    const discard = page.getByRole('button', { name: `Huỷ bài đang chờ: ${CAPTION}` });
    const box = await discard.boundingBox();
    expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44);
    await discard.click();
    await expect(card(page)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Bảng tin' })).toBeFocused();
    expect(bodies).toHaveLength(0);
  });

  test('a queued post is sent by itself when the connection comes back', async ({ page, context }) => {
    const { saved, bodies } = await mockCreate(page, 'posts');
    await page.goto('/');
    await signIn(page);
    await context.setOffline(true);
    await fillAndSubmit(page);
    await expect(page.getByText('Đang chờ đồng bộ')).toBeVisible();

    await context.setOffline(false);
    await expect(page.getByText('Đang chờ đồng bộ')).toHaveCount(0);
    await expect(card(page)).toHaveCount(1);
    await expect(card(page)).not.toHaveAttribute('aria-busy', 'true');
    expect(bodies).toHaveLength(1);
    expect(saved.size).toBe(1);
  });

  test('a queued post with its image survives a reload and is sent on the next visit', async ({ page, context }) => {
    const { saved } = await mockCreate(page, 'posts');
    const uploads: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('api.cloudinary.com')) uploads.push(request.postData() ?? '');
    });
    await page.goto('/');
    await signIn(page);
    await context.setOffline(true);
    await fillAndSubmit(page);
    await expect(page.getByText('Đang chờ đồng bộ')).toBeVisible();

    await page.goto('about:blank'); // đóng app khi vẫn đang offline
    await context.setOffline(false);
    expect(saved.size).toBe(0);
    await page.goto('/');
    await expect.poll(() => saved.size).toBe(1);
    await expect(card(page)).toHaveCount(1);
    await expect(page.getByText('Đang chờ đồng bộ')).toHaveCount(0);
    expect(uploads).toHaveLength(1);
  });

  test('a Pusher event for a post that looked failed clears the banner and shows one real card', async ({ page }) => {
    const pusher = await mockPusher(page);
    const { saved, bodies } = await mockCreate(page, 'posts', { failAfterSave: [1] });
    await page.goto('/');
    await expect.poll(() => pusher.subscribers('posts')).toBe(1);
    await signIn(page);
    await fillAndSubmit(page);
    const form = composer(page);
    await expect(form.getByRole('alert')).toBeVisible();

    pusher.publish('posts', [...saved.values()][0]!);
    await expect(form.getByRole('alert')).toHaveCount(0);
    await expect(card(page)).toHaveCount(1);
    expect(bodies).toHaveLength(1);
  });

  test('a rejected post leaves the feed and the banner offers retry', async ({ page }) => {
    const { saved, bodies } = await mockCreate(page, 'posts', { failAfterSave: [1] });
    await page.goto('/');
    await signIn(page);
    await fillAndSubmit(page);

    const form = composer(page);
    await expect(form.getByRole('alert')).toContainText(`Chưa gửi được “${CAPTION}”`);
    await expect(card(page)).toHaveCount(0);
    await expectNoAxeViolations(page);

    await form.getByRole('button', { name: `Thử lại: ${CAPTION}` }).click();
    await expect(card(page)).toHaveCount(1);
    await expect(form.getByRole('alert')).toHaveCount(0);
    await expect(form.getByLabel('Mô tả')).toHaveValue('');
    await expect(form.locator('button[type="submit"]')).toBeFocused();
    expect(bodies[1]!.clientRequestId).toBe(bodies[0]!.clientRequestId);
    expect(saved.size).toBe(1);
  });
});

test.describe('Flaky network and double submit (Bonus A1, Slide 36)', () => {
  test('a double click sends one request and creates one post', async ({ page, consoleErrors }) => {
    const response = createGate();
    await mockFirebaseAuth(page);
    await mockUpload(page);
    const { saved, bodies } = await mockCreate(page, 'posts', { responseGate: response.wait });
    await page.goto('/');
    await signIn(page);
    const form = composer(page);
    await form.getByLabel('Mô tả').fill(CAPTION);
    await form.getByLabel(/^Ảnh/).setInputFiles(IMAGE_FILE);
    const submit = form.locator('button[type="submit"]');
    await submit.dblclick();
    await submit.click({ force: true }); // thêm một lần khi request đầu còn đang chạy

    await expect.poll(() => bodies.length).toBe(1);
    await expect(card(page)).toHaveCount(1);
    response.open();
    await expect(submit).toHaveText('Đăng bài');
    await expect(page.getByRole('article')).toHaveCount(POSTS.length + 1);
    expect(bodies).toHaveLength(1);
    expect(saved.size).toBe(1);
    expect(consoleErrors).toEqual([]);
  });

  test('a lost response times out: the card is rolled back, the banner explains it, retry does not duplicate', async ({
    page,
  }) => {
    await page.clock.install();
    await mockFirebaseAuth(page);
    await mockUpload(page);
    const { saved, bodies } = await mockCreate(page, 'posts', { hangAfterSave: [1] });
    await page.goto('/');
    await signIn(page);
    await fillAndSubmit(page);
    const form = composer(page);
    await expect.poll(() => bodies.length).toBe(1);
    await expect(page.getByText('Đang đăng…')).toBeVisible();

    await page.clock.fastForward(SAVE_TIMEOUT_MS);
    await expect(form.getByRole('alert')).toContainText('Lưu bài quá 15 giây không phản hồi');
    await expect(card(page)).toHaveCount(0);
    await expect(form.getByLabel('Mô tả')).toHaveValue(CAPTION); // nội dung không bị mất

    await form.getByRole('button', { name: `Thử lại: ${CAPTION}` }).click();
    await expect.poll(() => bodies.length).toBe(2);
    await expect(form.getByRole('alert')).toHaveCount(0);
    await expect(form.locator('button[type="submit"]')).toHaveText('Đăng bài');
    await expect(card(page)).toHaveCount(1);
    expect(bodies[1]!.clientRequestId).toBe(bodies[0]!.clientRequestId);
    expect(saved.size).toBe(1); // server trả lại bài đã lưu, không tạo bài thứ hai
  });

  test('two tabs opening with the same queued post send it once', async ({ page, context }) => {
    await mockFirebaseAuth(page);
    await mockUpload(page);
    const first = await mockCreate(page, 'posts');
    await page.goto('/');
    await signIn(page);
    await context.setOffline(true);
    await fillAndSubmit(page);
    await expect(page.getByText('Đang chờ đồng bộ')).toBeVisible();
    await page.goto('about:blank');
    await context.setOffline(false);

    // Hai tab chung IndexedDB và phiên đăng nhập, mỗi tab một server giả: đếm được tab nào gửi.
    const other = await context.newPage();
    await isolateNetwork(other);
    await mockFirebaseAuth(other);
    await mockUpload(other);
    const second = await mockCreate(other, 'posts');
    await Promise.all([page.goto('/'), other.goto('/')]);
    await expect(page.getByText(/^Xin chào/)).toBeVisible();
    await expect(other.getByText(/^Xin chào/)).toBeVisible();

    await expect.poll(() => first.bodies.length + second.bodies.length).toBe(1);
    await expect(page.getByText('Đang chờ đồng bộ')).toHaveCount(0);
    await expect(other.getByText('Đang chờ đồng bộ')).toHaveCount(0);
    expect(first.bodies.length + second.bodies.length).toBe(1);
  });
});
