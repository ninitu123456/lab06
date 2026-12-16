import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createLineAsker, isYes } from '../src/agent/cli.js';

describe('createLineAsker', () => {
  it('reads answers line by line and returns "" (= reject) on EOF', async () => {
    const input = new PassThrough();
    const output = new PassThrough();
    const asker = createLineAsker(input, output);

    input.end('y\n');
    expect(await asker.ask('Áp dụng? ')).toBe('y');
    expect(await asker.ask('Áp dụng? ')).toBe('');
    asker.close();
  });
});

describe('isYes', () => {
  it('only accepts y / yes', () => {
    expect(['y', 'Y', ' yes ', 'YES'].map(isYes)).toEqual([true, true, true, true]);
    expect(['', 'n', 'no', 'ok', 'có'].map(isYes)).toEqual([false, false, false, false, false]);
  });
});