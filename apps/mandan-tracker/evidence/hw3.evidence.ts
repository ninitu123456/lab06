import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, WCAG_TAGS } from '../e2e/fixtures';

const OUT = path.resolve(process.cwd(), '../../docs/evidence/hw3-mandan-tracker');
mkdirSync(OUT, { recursive: true });

const SENTRY = /ingest\.us\.sentry\.io/;

test('screenshots: desktop, 360px phone, fan story dialog', async ({ page }) => {
  await page.route(SENTRY, (route) => route.fulfill({ status: 200, body: '{}' }));
  await page.goto('/');
  await page.screenshot({ path: path.join(OUT, '01-desktop.png'), fullPage: true });

  await page.getByRole('button', { name: /Xem phản ứng của/ }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.screenshot({ path: path.join(OUT, '02-fan-story-dialog.png') });
  await page.keyboard.press('Escape');

  await page.setViewportSize({ width: 360, height: 740 });
  await page.screenshot({ path: path.join(OUT, '03-mobile-360.png'), fullPage: true });
});

test('axe log', async ({ page }) => {
  await page.route(SENTRY, (route) => route.fulfill({ status: 200, body: '{}' }));
  await page.goto('/');
  const lines = [`axe-core, tags: ${WCAG_TAGS.join(', ')}`];
  const scan = async (label: string) => {
    const result = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    lines.push(
      `${label}: ${result.violations.length} violations, ${result.passes.length} rules passed, ` +
        `${result.incomplete.length} incomplete (${result.incomplete.map((rule) => rule.id).join(', ') || 'none'})`,
    );
    expect(result.violations).toEqual([]);
  };
  await scan('page (desktop 1280px)');
  await page.getByRole('button', { name: /Xem phản ứng của/ }).first().click();
  await scan('fan story dialog open');
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 360, height: 740 });
  await scan('page (phone 360px)');
  writeFileSync(path.join(OUT, 'axe.txt'), `${lines.join('\n')}\n`);
});

/** Chứng minh browserTracingIntegration đo LCP/CLS/INP: đọc chính gói tin SDK định gửi đi. */
test('Sentry records LCP, CLS and INP', async ({ page }) => {
  const bodies: string[] = [];
  await page.route(SENTRY, async (route) => {
    bodies.push(route.request().postData() ?? '');
    await route.fulfill({ status: 200, body: '{}' });
  });
  await page.goto('/');
  await page.getByRole('button', { name: /Xem phản ứng của/ }).first().click();
  await page.keyboard.press('Escape');
  // Web Vitals chốt số khi trang bị ẩn; rời trang là cách thật nhất để kích hoạt.
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('pagehide'));
  });
  const sent = () => bodies.join('\n');
  await expect.poll(() => ['lcp', 'cls', 'inp'].filter((vital) => new RegExp(`"[^"]*\\b${vital}\\b[^"]*"`, 'i').test(sent())), { timeout: 15_000 }).toEqual(['lcp', 'cls', 'inp']);

  const keys = [...new Set(sent().match(/"[^"]*\b(?:lcp|cls|inp)\b[^"]*":(?:\{[^{}]*\}|"[^"]*"|[\d.]+)/gi) ?? [])];
  writeFileSync(
    path.join(OUT, 'sentry-web-vitals.txt'),
    `Sentry envelopes intercepted in the browser (fake DSN, nothing left the machine).\nWeb Vitals fields found:\n${keys.join('\n')}\n`,
  );
});
