import { axeViolations, expect, mockApi, OWN_DOSSIER, test } from './fixtures';

const PAGES = [
  { path: '/', heading: /S3T Pulse/ },
  { path: '/dossiers', heading: 'Hồ sơ bằng chứng' },
  { path: `/dossier/${OWN_DOSSIER._id}`, heading: OWN_DOSSIER.title },
  { path: '/reels', heading: 'Reels Handcam' },
  { path: '/petition', heading: 'Petition' },
  { path: '/tracker', heading: /Crisis & Table Tracker/ },
  { path: '/agent', heading: 'Trợ lý WebMCP' },
] as const;

test.describe('axe-core: WCAG 2.2 A/AA on every page, both themes', () => {
  for (const target of PAGES) {
    test(`${target.path} has 0 violations in light and dark mode`, async ({ page }) => {
      await mockApi(page);
      await page.goto(target.path);
      await expect(page.getByRole('heading', { level: 1, name: target.heading })).toBeVisible();
      expect(await axeViolations(page)).toEqual([]);

      await page.getByRole('button', { name: 'Giao diện tối' }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      expect(await axeViolations(page)).toEqual([]);
    });
  }
});

test.describe('WCAG 1.4.10 Reflow at 320 CSS px', () => {
  test.use({ viewport: { width: 320, height: 720 } });

  for (const target of PAGES) {
    test(`${target.path} has no horizontal page scroll`, async ({ page }) => {
      await mockApi(page);
      await page.goto(target.path);
      await expect(page.getByRole('heading', { level: 1, name: target.heading })).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});