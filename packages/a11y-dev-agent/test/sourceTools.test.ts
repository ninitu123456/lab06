import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readSource, searchSource } from '../src/agent/sourceTools.js';

let root: string;

beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'a11y-src-'));
  await mkdir(path.join(root, 'apps', 'web', 'src', 'components'), { recursive: true });
  await writeFile(
    path.join(root, 'apps', 'web', 'src', 'components', 'Like.tsx'),
    ['export const Like = () => (', '  <div className="like" onClick={go}>♡</div>', ');', ''].join('\n'),
  );
  await writeFile(path.join(root, 'apps', 'web', 'src', '.env.ts'), 'className="like"\n');
});

afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('searchSource', () => {
  it('finds a distinctive snippet with repo-relative path and 1-based line', async () => {
    expect(await searchSource(root, 'apps/web/src', 'className="like"')).toEqual([
      { file: 'apps/web/src/components/Like.tsx', line: 2, text: '<div className="like" onClick={go}>♡</div>' },
    ]);
  });

  it('refuses a source dir outside the repo', async () => {
    await expect(searchSource(root, '../..', 'x')).rejects.toThrow('escapes');
  });
});

describe('readSource', () => {
  it('returns numbered lines for the requested range', async () => {
    const result = await readSource(root, 'apps/web/src/components/Like.tsx', 2, 2);
    expect(result).toMatchObject({ file: 'apps/web/src/components/Like.tsx', from: 2, to: 2 });
    expect(result.content).toBe('   2|   <div className="like" onClick={go}>♡</div>');
  });

  it('blocks .env files and traversal', async () => {
    await expect(readSource(root, 'apps/web/src/.env.ts')).rejects.toThrow('env');
    await expect(readSource(root, '../outside.ts')).rejects.toThrow('escapes');
  });
});