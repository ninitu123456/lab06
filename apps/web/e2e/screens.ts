import { expect, type Page } from '@playwright/test';
import { STORIES } from './fixtures';
import { IMAGE_FILE, mockCreate, mockFirebaseAuth, mockUpload, signIn } from './posting.helpers';

async function signedIn(page: Page) {
  await mockFirebaseAuth(page);
  await page.goto('/');
  await signIn(page);
}

async function submitPost(page: Page) {
  const form = page.locator('form', { hasText: 'Đăng bằng chứng mới' });
  await form.getByLabel('Mô tả').fill('Bằng chứng đang chờ');
  await form.getByLabel(/^Ảnh/).setInputFiles(IMAGE_FILE);
  await form.getByRole('button', { name: 'Đăng bài' }).click();
}

/** Mọi trạng thái của giao diện có màu hoặc phần tử tương tác riêng. Dùng cho test theme, touch target và bằng chứng. */
export const SCREENS: { name: string; open: (page: Page) => Promise<void> }[] = [
  {
    name: 'feed, signed out',
    open: async (page) => {
      await page.goto('/');
      await expect(page.getByRole('article').first()).toBeVisible();
      await page.getByRole('button', { name: /^Thích bài/ }).first().click(); // có cả nút đang bật lẫn đang tắt
    },
  },
  {
    name: 'sign-up dialog with errors',
    open: async (page) => {
      await page.goto('/');
      await page.getByRole('button', { name: 'Đăng ký' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('button', { name: 'Đăng ký' }).click();
      await expect(dialog.getByText('Email không hợp lệ')).toBeVisible();
    },
  },
  {
    name: 'story viewer',
    open: async (page) => {
      await page.goto('/');
      await page.getByRole('button', { name: `Xem story của ${STORIES[0]!.username}` }).click();
      await expect(page.getByRole('dialog')).toBeVisible();
    },
  },
  {
    name: 'composers, signed in, with an error',
    open: async (page) => {
      await signedIn(page);
      await page.getByRole('button', { name: 'Đăng bài' }).click();
      await expect(page.getByRole('alert')).toBeVisible();
    },
  },
  {
    name: 'AI caption suggestion ready',
    open: async (page) => {
      await page.route('**/api/v2/captions/suggest', (route) =>
        route.fulfill({ contentType: 'text/plain; charset=utf-8', body: 'Khán đài B lúc mở cổng trước trận chung kết.' }),
      );
      await signedIn(page);
      await page.getByLabel('Mô tả').fill('trận chung kết, khán đài B');
      await page.getByRole('button', { name: 'Gợi ý mô tả bằng AI' }).click();
      await expect(page.getByRole('button', { name: 'Dùng gợi ý này' })).toBeVisible();
    },
  },
  {
    name: 'post waiting offline',
    open: async (page) => {
      await signedIn(page);
      await page.context().setOffline(true);
      await submitPost(page);
      await expect(page.getByText('Đang chờ đồng bộ')).toBeVisible();
    },
  },
  {
    name: 'post that failed, with retry',
    open: async (page) => {
      await mockUpload(page);
      await mockCreate(page, 'posts', { failAfterSave: [1] });
      await signedIn(page);
      await submitPost(page);
      await expect(page.getByRole('button', { name: /^Thử lại/ })).toBeVisible();
    },
  },
];
