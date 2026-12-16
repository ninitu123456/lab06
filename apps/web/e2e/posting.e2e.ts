import AxeBuilder from '@axe-core/playwright';
import { expect, POSTS, test } from './fixtures';
import {
  createGate,
  IMAGE_FILE,
  mockCreate,
  mockFirebaseAuth,
  mockPusher,
  mockUpload,
  signIn,
  USER,
} from './posting.helpers';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const CAPTION = 'Bằng chứng E2E';

test.describe('Create a post (HW1: progress, optimistic, dedupe)', () => {
  test('shows an optimistic card with progress, keeps focus, then exactly one real card even if Pusher echoes first', async ({
    page,
    consoleErrors,
  }) => {
    const upload = createGate();
    const response = createGate();
    const pusher = await mockPusher(page);
    await mockFirebaseAuth(page);
    await mockUpload(page, upload.wait);
    // Pusher echo tới khi HTTP response còn đang bị giữ: đúng tình huống dễ nhân đôi card.
    await mockCreate(page, 'posts', {
      responseGate: response.wait,
      onSaved: (record) => pusher.publish('posts', record),
    });

    await page.goto('/');
    await expect.poll(() => pusher.subscribers('posts')).toBe(1);
    await signIn(page);

    const form = page.locator('form', { hasText: 'Đăng bằng chứng mới' });
    await form.getByLabel('Mô tả').fill(CAPTION);
    await form.getByLabel(/^Ảnh/).setInputFiles(IMAGE_FILE);
    const submit = form.locator('button[type="submit"]');
    await submit.focus();
    await page.keyboard.press('Enter');

    const cards = page.getByRole('article').filter({ hasText: CAPTION });
    await expect(cards).toHaveCount(1);
    await expect(page.getByText('Đang đăng…')).toBeVisible();
    await expect(cards).toHaveAttribute('aria-busy', 'true');
    await expect(form.getByRole('progressbar')).toBeVisible();
    // WCAG 2.4.3: nút đang giữ focus không được đẩy focus ra <body> khi form bận.
    await expect(submit).toBeFocused();
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);

    upload.open();
    // Bài thật tới qua Pusher trước HTTP response -> card tạm biến mất, vẫn chỉ 1 card.
    await expect(page.getByText('Đang đăng…')).toHaveCount(0);
    await expect(cards).toHaveCount(1);

    response.open();
    await expect(submit).toHaveText('Đăng bài');
    await expect(cards).toHaveCount(1);
    await expect(page.getByRole('article')).toHaveCount(POSTS.length + 1);
    await expect(submit).toBeFocused();
    expect(consoleErrors).toEqual([]);
  });

  test('retrying after a lost response reuses clientRequestId, so the server keeps one post', async ({ page }) => {
    await mockFirebaseAuth(page);
    await mockUpload(page);
    const { saved, bodies } = await mockCreate(page, 'posts', { failAfterSave: [1] });

    await page.goto('/');
    await signIn(page);
    const form = page.locator('form', { hasText: 'Đăng bằng chứng mới' });
    await form.getByLabel('Mô tả').fill(CAPTION);
    await form.getByLabel(/^Ảnh/).setInputFiles(IMAGE_FILE);
    await form.getByRole('button', { name: 'Đăng bài' }).click();
    await expect(form.getByRole('alert')).toContainText('HTTP 500');

    await form.getByRole('button', { name: 'Đăng bài' }).click();
    // Card tạm hiện trước khi POST đi: phải chờ server nhận đủ 2 request rồi mới kiểm tra kết quả cuối.
    await expect.poll(() => bodies.length).toBe(2);
    await expect(page.getByText('Đang đăng…')).toHaveCount(0);
    await expect(page.getByRole('article').filter({ hasText: CAPTION })).toHaveCount(1);
    await expect(form.getByRole('alert')).toHaveCount(0);
    expect(bodies[1]!.clientRequestId).toBe(bodies[0]!.clientRequestId);
    expect(saved.size).toBe(1);
  });
});

test.describe('Create a story (HW1: double submit)', () => {
  test('pressing submit twice while the token refreshes creates one story and keeps focus', async ({ page }) => {
    const refresh = createGate();
    await mockFirebaseAuth(page, { refreshGate: refresh.wait });
    await mockUpload(page);
    const { saved, bodies } = await mockCreate(page, 'stories');

    await page.goto('/');
    await signIn(page);
    const form = page.getByRole('form', { name: 'Đăng story' });
    await form.getByLabel(/^Ảnh story/).setInputFiles(IMAGE_FILE);
    const submit = form.locator('button[type="submit"]');
    await submit.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await expect(submit).toBeFocused();

    refresh.open();
    await expect(page.getByRole('button', { name: `Xem story của ${USER.displayName}` }).first()).toBeVisible();
    await expect(submit).toHaveText('Đăng story');
    expect(bodies).toHaveLength(1);
    expect(saved.size).toBe(1);
    await expect(submit).toBeFocused();
  });
});
