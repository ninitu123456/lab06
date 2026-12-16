import { expect, test } from './fixtures';
import { measureInp, type InpResult, type InpRun } from './inp';

/** Ngưỡng "tốt" của INP theo web.dev. */
const GOOD_INP_MS = 200;

test.describe('INP while AI text is streaming (Bonus A4)', () => {
  test.setTimeout(90_000);

  for (const state of ['isolated', 'feed'] as const) {
    test(`${state}: one update per frame keeps typing responsive`, async ({ context }, testInfo) => {
      const run = async (batching: InpRun['batching']): Promise<InpResult> => {
        const page = await context.newPage();
        const result = await measureInp(page, { state, batching });
        await page.close();
        testInfo.annotations.push({ type: 'inp', description: JSON.stringify(result) });
        return result;
      };
      const unbatched = await run('none');
      const batched = await run('frame');

      expect(batched.inpMs).toBeLessThanOrEqual(GOOD_INP_MS);
      expect(batched.commits / batched.pieces).toBeLessThan(0.6 * (unbatched.commits / unbatched.pieces));
      // Mỗi lần vẽ chỉ một đoạn chữ thì INP đã thấp sẵn, gom hay không cũng vậy. Vẽ lại cả bảng tin thì khác hẳn.
      if (state === 'feed') expect(batched.inpMs).toBeLessThan(unbatched.inpMs);
    });
  }
});
