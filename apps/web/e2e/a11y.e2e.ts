import { background, DARK, expectNoViolations, LIGHT } from './axe';
import { expect, test } from './fixtures';
import { SCREENS } from './screens';

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} theme has no WCAG 2.2 AA violations, contrast included`, () => {
    test.use({ colorScheme });
    for (const screen of SCREENS) {
      test(screen.name, async ({ page }) => {
        await screen.open(page);
        expect(await background(page)).toBe(colorScheme === 'dark' ? DARK : LIGHT);
        await expectNoViolations(page);
      });
    }
  });
}
