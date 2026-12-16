/**
 * Ảnh, kết quả axe và số đo INP cho Bonus A4:
 * `npx playwright test -c playwright.evidence.config.ts a4`
 * UI thật của app; Firebase, Cloudinary và API được mock, AI được thay bằng một server stream chữ ở máy.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { runAxe, WCAG_TAGS } from '../e2e/axe';
import { expect, isolateNetwork, test } from '../e2e/fixtures';
import { measureInp, type InpResult, type InpRun } from '../e2e/inp';
import { mockFirebaseAuth, signIn } from '../e2e/posting.helpers';
import { SCREENS } from '../e2e/screens';

const OUT = path.resolve(process.cwd(), '../../docs/evidence/bonus-a4-hardening');
const out = (name: string) => path.join(OUT, name);
const THEMES = ['light', 'dark'] as const;

test.describe.configure({ mode: 'serial' });
test.beforeEach(async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  await page.route('https://res.cloudinary.com/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420"><rect width="640" height="420" fill="#334155"/><text x="320" y="220" fill="#fff" font-family="sans-serif" font-size="30" text-anchor="middle">Mock CDN</text></svg>',
    }),
  );
});

const screen = (name: string) => SCREENS.find((item) => item.name === name)!;

for (const [index, theme] of THEMES.entries()) {
  test(`screenshots, ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await screen('AI caption suggestion ready').open(page);
    await page.screenshot({ path: out(`0${index + 1}-feed-${theme}.png`), fullPage: true });
  });
}

test('screenshots, focus ring and disguised file', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.setViewportSize({ width: 900, height: 620 });
  await screen('sign-up dialog with errors').open(page);
  await page.keyboard.press('Shift+Tab');
  await page.screenshot({ path: out('03-dialog-focus-ring-dark.png') });

  await page.emulateMedia({ colorScheme: 'light' });
  await mockFirebaseAuth(page);
  await page.goto('/');
  await signIn(page);
  const form = page.locator('form', { hasText: 'Đăng bằng chứng mới' });
  await form.getByLabel('Mô tả').fill('Ảnh bằng chứng');
  await form.getByLabel(/^Ảnh/).setInputFiles({
    name: 'anh.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('MZ\x90\x00 not an image', 'latin1'),
  });
  await expect(form.getByRole('alert')).toBeVisible();
  await form.screenshot({ path: out('04-disguised-exe-blocked.png') });
});

test('axe on every screen in both themes', async ({ browser, baseURL }) => {
  const lines = [`axe-core, tags: ${WCAG_TAGS.join(', ')}`, ''];
  for (const theme of THEMES) {
    for (const item of SCREENS) {
      // Mỗi màn hình một context mới: hàng đợi offline và phiên đăng nhập không lẫn sang màn hình sau.
      const context = await browser.newContext({ colorScheme: theme, baseURL });
      const page = await context.newPage();
      await isolateNetwork(page);
      await item.open(page);
      const { violations, contrastChecked } = await runAxe(page);
      lines.push(`${theme.padEnd(5)} | ${item.name}: ${violations.length} violations, contrast measured on ${contrastChecked} elements`);
      lines.push(...violations.map((violation) => `  - ${violation}`));
      expect(violations).toEqual([]);
      await context.close();
    }
  }
  writeFileSync(out('axe-results.txt'), `${lines.join('\n')}\n`);
});

test('INP with and without batching', async ({ context }) => {
  const RUNS = 5;
  const median = (values: number[]) => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)]!;
  const lines = [
    `Chrome, CPU slowed 4x, 30 real keystrokes while text streams over HTTP (about 200 pieces per second), ${RUNS} runs.`,
    'INP is the slowest keystroke of a run. Event Timing rounds to 8 ms and leaves out anything under 16 ms.',
  ];
  for (const state of ['isolated', 'feed'] as const) {
    lines.push('', state === 'isolated' ? 'State inside the suggestion component (this app)' : 'State in the parent of a 300-post feed (the mistake)');
    for (const batching of ['none', 'frame'] as const satisfies InpRun['batching'][]) {
      const results: InpResult[] = [];
      for (let run = 0; run < RUNS; run += 1) {
        const page = await context.newPage();
        results.push(await measureInp(page, { state, batching }));
        await page.close();
      }
      const perPiece = results.map((result) => Math.round((result.commits / result.pieces) * 100));
      lines.push(
        `  ${batching === 'none' ? 'setState for every piece  ' : 'one update per frame      '} INP median ${median(results.map((r) => r.inpMs))} ms ` +
          `(runs: ${results.map((r) => r.inpMs).join(', ')}) | React updates per 100 pieces: ${median(perPiece)}`,
      );
    }
  }
  writeFileSync(out('inp.txt'), `${lines.join('\n')}\n`);
});
