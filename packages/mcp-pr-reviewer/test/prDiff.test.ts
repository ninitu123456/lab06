import { describe, expect, it } from 'vitest';
import type { ChangedFile } from '../src/lib/github.js';
import { buildPrDiff, MAX_FILE_CHARS, MAX_TOTAL_CHARS, numberPatchLines } from '../src/lib/prDiff.js';

const file = (filename: string, patch: string | undefined = '@@ -1 +1 @@\n-a\n+b'): ChangedFile => ({
  filename,
  status: 'modified',
  additions: 1,
  deletions: 1,
  ...(patch === undefined ? {} : { patch }),
});
const bigPatch = (chars: number) => `@@ -0,0 +1,9999 @@\n${'+const value = 1;\n'.repeat(Math.ceil(chars / 17))}`;

describe('numberPatchLines', () => {
  it('numbers the lines of the new version and leaves removed lines unnumbered', () => {
    const patch = ['@@ -10,3 +20,3 @@ fn', ' same', '-old', '+new', '\\ No newline at end of file', '@@ -40 +50 @@', '+last'].join('\n');
    expect(numberPatchLines(patch).split('\n')).toEqual([
      '@@ -10,3 +20,3 @@ fn',
      '   20  same',
      '      -old',
      '   21 +new',
      '      \\ No newline at end of file',
      '@@ -40 +50 @@',
      '   50 +last',
    ]);
  });
});

describe('buildPrDiff', () => {
  it.each([
    ['apps/api/.env', 'sensitive'],
    ['.env.production', 'sensitive'],
    ['certs/server.pem', 'sensitive'],
    ['firebase-service-account.json', 'sensitive'],
    ['apps/web/package-lock.json', 'lockfile'],
    ['apps/web/dist/index.js', 'generated'],
  ])('names %s without sending its content (%s)', (path, reason) => {
    expect(buildPrDiff([file(path, '@@ -0,0 +1 @@\n+top-secret')])).toEqual({ files: [], skipped: [{ path, reason }] });
  });

  it('skips files GitHub sends without a patch, and keeps .env.example', () => {
    const { filename, status, additions, deletions } = file('logo.png');
    const diff = buildPrDiff([{ filename, status, additions, deletions }, file('apps/api/.env.example')]);
    expect(diff.skipped).toEqual([{ path: 'logo.png', reason: 'binary_or_too_large' }]);
    expect(diff.files.map((item) => item.path)).toEqual(['apps/api/.env.example']);
  });

  it('cuts a huge patch at a line end and says so', () => {
    const [cut] = buildPrDiff([file('src/a.ts', bigPatch(MAX_FILE_CHARS * 2))]).files;
    expect(cut?.truncated).toBe(true);
    expect(cut?.patch.length).toBeLessThanOrEqual(MAX_FILE_CHARS);
    expect(cut?.patch.endsWith('const value = 1;')).toBe(true);
  });

  it('spends the total budget on code before documents and lists what did not fit', () => {
    const code = Array.from({ length: 5 }, (_, i) => file(`src/${i}.ts`, bigPatch(MAX_FILE_CHARS * 2)));
    const diff = buildPrDiff([file('docs/notes.md', bigPatch(MAX_FILE_CHARS)), ...code]);
    expect(diff.files.reduce((sum, item) => sum + item.patch.length, 0)).toBeLessThanOrEqual(MAX_TOTAL_CHARS);
    expect(diff.files.slice(0, 5).map((item) => item.path)).toEqual(code.map((item) => item.filename));
  });
});
