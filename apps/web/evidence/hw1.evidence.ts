/**
 * Ảnh và báo cáo axe cho Homework 1: `npx playwright test -c playwright.evidence.config.ts hw1`
 * UI thật của app; mạng được mock hoàn toàn (không gọi Firebase, Cloudinary hay Pusher thật).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, STORIES, test } from '../e2e/fixtures';
import { createGate, IMAGE_FILE, mockCreate, mockFirebaseAuth, mockUpload, signIn } from '../e2e/posting.helpers';

const OUT = path.resolve(process.cwd(), '../../docs/evidence/hw1-media-social');
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const shot = (name: string) => path.join(OUT, name);
const axeLines: string[] = [];

test.describe.configure({ mode: 'serial' });

/** Ảnh minh hoạ tự vẽ (SVG) thay cho CDN, để ảnh chụp không có khung trống. */
test.beforeEach(async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  await page.route('https://res.cloudinary.com/**', (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop() ?? '';
    const hue = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360;
    return route.fulfill({
      contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420"><rect width="640" height="420" fill="hsl(${hue} 45% 32%)"/><text x="320" y="220" fill="#fff" font-family="sans-serif" font-size="30" text-anchor="middle">Mock CDN: ${name}</text></svg>`,
    });
  });
});

async function recordAxe(page: Page, screen: string) {
  const { violations, passes } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  axeLines.push(`${screen}: ${violations.length} violations, ${passes.length} rules passed`);
  axeLines.push(...violations.map((v) => `  - ${v.id}: ${v.help}`));
  expect(violations).toEqual([]);
}

test('feed and stories strip', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('article').first()).toBeVisible();
  await page.screenshot({ path: shot('01-feed-stories.png'), fullPage: true });
  await recordAxe(page, 'Feed + stories strip');
});

test('story viewer opened with the keyboard', async ({ page }) => {
  await page.goto('/');
  const opener = page.getByRole('button', { name: `Xem story của ${STORIES[0]!.username}` });
  await opener.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('dialog', { name: `Story của ${STORIES[1]!.username}` })).toBeVisible();
  await page.screenshot({ path: shot('02-story-viewer-keyboard.png') });
  await recordAxe(page, 'Story viewer (dialog, opened with Enter)');
});

test('optimistic card while the image uploads', async ({ page }) => {
  const upload = createGate();
  await mockFirebaseAuth(page);
  await mockUpload(page, upload.wait);
  await mockCreate(page, 'posts');
  await page.goto('/');
  await signIn(page);
  const form = page.locator('form', { hasText: 'Đăng bằng chứng mới' });
  await form.getByLabel('Mô tả').fill('Bằng chứng mới từ khán đài B');
  await form.getByLabel(/^Ảnh/).setInputFiles(IMAGE_FILE);
  await form.getByRole('button', { name: 'Đăng bài' }).click();
  await expect(page.getByText('Đang đăng…')).toBeVisible();
  await expect(form.getByRole('progressbar')).toBeVisible();
  await page.screenshot({ path: shot('03-optimistic-card.png'), fullPage: true });
  await recordAxe(page, 'Signed in, upload in progress, optimistic card');
  upload.open();
  await expect(page.getByText('Đang đăng…')).toHaveCount(0);
});

test.afterAll(() => {
  writeFileSync(shot('axe-results.txt'), `axe-core, tags: ${WCAG_TAGS.join(', ')}\n\n${axeLines.join('\n')}\n`);
});
