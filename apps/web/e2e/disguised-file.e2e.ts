import { expect, test } from './fixtures';
import { IMAGE_FILE, mockCreate, mockFirebaseAuth, mockUpload, signIn } from './posting.helpers';

/** File chạy được trên Windows, đổi tên thành ảnh: trình duyệt vẫn báo image/jpeg. */
const DISGUISED = { name: 'anh.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('MZ\x90\x00 not an image', 'latin1') };

test.describe('Executable renamed to .jpg', () => {
  for (const [kind, heading, label] of [
    ['posts', 'Đăng bằng chứng mới', /^Ảnh/],
    ['stories', 'Đăng story', /^Ảnh story/],
  ] as const) {
    test(`is refused for ${kind} before any request leaves the browser`, async ({ page, consoleErrors }) => {
      const uploads: string[] = [];
      page.on('request', (request) => {
        if (/media\/sign|api\.cloudinary\.com/.test(request.url())) uploads.push(request.url());
      });
      await mockFirebaseAuth(page);
      await mockUpload(page);
      const { bodies } = await mockCreate(page, kind);
      await page.goto('/');
      await signIn(page);

      const form = page.locator('form', { has: page.getByRole('heading', { name: heading }) });
      const input = form.getByLabel(label);
      await input.setInputFiles(DISGUISED);
      await expect(form.getByRole('alert')).toContainText('không phải ảnh JPEG, PNG hoặc WebP');
      await expect(input).toHaveValue('');
      await form.getByRole('textbox').fill('Bằng chứng');
      await form.getByRole('button', { name: /^Đăng/ }).click();
      await expect(form.getByRole('alert')).toContainText('Hãy chọn một ảnh');
      expect(uploads).toEqual([]);
      expect(bodies).toEqual([]);

      // Chọn lại ảnh thật: hết lỗi và đăng được.
      await input.setInputFiles(IMAGE_FILE);
      await expect(form.getByRole('alert')).toHaveCount(0);
      await form.getByRole('button', { name: /^Đăng/ }).click();
      await expect.poll(() => bodies.length).toBe(1);
      expect(uploads).toHaveLength(2);
      expect(consoleErrors).toEqual([]);
    });
  }
});
