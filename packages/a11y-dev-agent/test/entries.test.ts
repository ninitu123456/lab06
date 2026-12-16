import type { Dirent } from 'node:fs';
import { mkdir, mkdtemp, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { entryKind } from '../src/lib/entries.js';

let dir: string;
beforeEach(async () => {
  dir = await realpath(await mkdtemp(path.join(tmpdir(), 'a11y-entries-')));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

/** Dirent như Node trả về cho file đã được OneDrive đồng bộ: báo là symlink dù không trỏ đi đâu. */
const reparsePoint = (name: string) =>
  ({ name, isFile: () => false, isDirectory: () => false, isSymbolicLink: () => true }) as Dirent;

it('treats a OneDrive reparse point (a "link" to itself) as the file it is', async () => {
  await writeFile(path.join(dir, 'a.ts'), '');
  await mkdir(path.join(dir, 'sub'));
  expect(await entryKind(reparsePoint('a.ts'), path.join(dir, 'a.ts'))).toBe('file');
  expect(await entryKind(reparsePoint('sub'), path.join(dir, 'sub'))).toBe('directory');
});

it('does not follow a real link and survives a broken one', async () => {
  await mkdir(path.join(dir, 'target'));
  await symlink(path.join(dir, 'target'), path.join(dir, 'link'), 'junction');
  const link = (await readdir(dir, { withFileTypes: true })).find((entry) => entry.name === 'link');
  expect(link).toBeDefined();
  expect(await entryKind(link!, path.join(dir, 'link'))).toBeUndefined();
  expect(await entryKind(reparsePoint('gone'), path.join(dir, 'gone'))).toBeUndefined();
});
