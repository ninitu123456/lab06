import { PassThrough, Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createLineAsker } from '../src/cli.js';

describe('createLineAsker (piped stdin)', () => {
  it('keeps answers that arrive BEFORE the question is asked', async () => {
    const input = Readable.from(['n\ny\n']); // cả hai dòng tới ngay, trước câu hỏi
    const asker = createLineAsker(input, new PassThrough());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await asker.ask('Q1? ')).toBe('n');
    expect(await asker.ask('Q2? ')).toBe('y');
    asker.close();
  });

  it('returns "" (deny) instead of crashing when input hits EOF', async () => {
    const asker = createLineAsker(Readable.from([]), new PassThrough());
    await expect(asker.ask('Q? ')).resolves.toBe('');
    asker.close();
  });
});
