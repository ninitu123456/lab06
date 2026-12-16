/**
 * Ảnh, nội dung IndexedDB và báo cáo axe cho Bonus A1:
 * `npx playwright test -c playwright.evidence.config.ts a1`
 * UI thật của app; Firebase, Cloudinary và API được mock, chế độ offline là của trình duyệt (context.setOffline).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from '../e2e/fixtures';
import { IMAGE_FILE, mockCreate, mockFirebaseAuth, mockUpload, signIn } from '../e2e/posting.helpers';
import { SAVE_TIMEOUT_MS } from '../src/lib/sendPost';

const OUT = path.resolve(process.cwd(), '../../docs/evidence/bonus-a1-offline-queue');
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const CAPTION = 'Bằng chứng chụp lúc mất mạng';
const out = (name: string) => path.join(OUT, name);
const axeLines: string[] = [];

test.describe.configure({ mode: 'serial' });

test.beforeEach(async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  await page.route('https://res.cloudinary.com/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420"><rect width="640" height="420" fill="#334155"/><text x="320" y="220" fill="#fff" font-family="sans-serif" font-size="30" text-anchor="middle">Mock CDN</text></svg>',
    }),
  );
  await mockFirebaseAuth(page);
  await mockUpload(page);
});

async function submitPost(page: Page) {
  const form = page.locator('form', { hasText: 'Đăng bằng chứng mới' });
  await form.getByLabel('Mô tả').fill(CAPTION);
  await form.getByLabel(/^Ảnh/).setInputFiles(IMAGE_FILE);
  await form.getByRole('button', { name: 'Đăng bài' }).click();
  return form;
}

async function recordAxe(page: Page, screen: string) {
  const { violations, passes } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  axeLines.push(`${screen}: ${violations.length} violations, ${passes.length} rules passed`);
  axeLines.push(...violations.map((v) => `  - ${v.id}: ${v.help}`));
  expect(violations).toEqual([]);
}

/** Đọc thẳng IndexedDB của trang: bằng chứng bài và ảnh nằm trên đĩa, không chỉ trong state của React. */
const dumpOutbox = (page: Page) =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('lab06-outbox');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const readAll = (store: string) =>
      new Promise<Record<string, unknown>[]>((resolve) => {
        const request = db.transaction(store).objectStore(store).getAll();
        request.onsuccess = () => resolve(request.result as Record<string, unknown>[]);
      });
    const posts = await readAll('posts');
    const media = (await readAll('media')).map(({ blob, ...row }) => ({
      ...row,
      blob: blob instanceof Blob ? `Blob(${blob.type}, ${blob.size} bytes)` : String(blob),
    }));
    db.close();
    return { database: db.name, version: db.version, posts, media };
  });

test('offline post waits in IndexedDB, then syncs when online', async ({ page, context }) => {
  const { bodies } = await mockCreate(page, 'posts');
  await page.goto('/');
  await signIn(page);
  await context.setOffline(true);
  await submitPost(page);
  await expect(page.getByText('Đang chờ đồng bộ')).toBeVisible();
  await page.screenshot({ path: out('01-pending-sync-badge.png'), fullPage: true });
  await recordAxe(page, 'Offline, post waiting with the pending sync badge');
  const before = await dumpOutbox(page);
  const sentWhileOffline = bodies.length;

  await context.setOffline(false);
  await expect(page.getByText('Đang chờ đồng bộ')).toHaveCount(0);
  await expect.poll(async () => (await dumpOutbox(page)).posts.length).toBe(0);
  await page.screenshot({ path: out('02-synced-after-online.png'), fullPage: true });
  writeFileSync(
    out('indexeddb-outbox.txt'),
    [
      `While offline (POST /api/v2/posts sent: ${sentWhileOffline})`,
      JSON.stringify(before, null, 2),
      '',
      `After the window went online (POST /api/v2/posts sent: ${bodies.length})`,
      JSON.stringify(await dumpOutbox(page), null, 2),
      '',
    ].join('\n'),
  );
});

test('timeout rolls the card back and shows the banner', async ({ page }) => {
  await page.clock.install();
  const { bodies } = await mockCreate(page, 'posts', { hangAfterSave: [1] });
  await page.goto('/');
  await signIn(page);
  const form = await submitPost(page);
  await expect.poll(() => bodies.length).toBe(1);
  await page.clock.fastForward(SAVE_TIMEOUT_MS);
  await expect(form.getByRole('alert')).toBeVisible();
  await page.screenshot({ path: out('03-timeout-failure-banner.png'), fullPage: true });
  await recordAxe(page, 'Timeout, failure banner with retry and discard');

  await page.setViewportSize({ width: 360, height: 740 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  axeLines.push(`Horizontal overflow at 360px with the banner open: ${Math.max(0, overflow)}px`);
  await form.getByRole('alert').scrollIntoViewIfNeeded();
  await page.screenshot({ path: out('04-failure-banner-360px.png') });
});

test.afterAll(() => {
  writeFileSync(out('axe-results.txt'), `axe-core, tags: ${WCAG_TAGS.join(', ')}\n\n${axeLines.join('\n')}\n`);
});
