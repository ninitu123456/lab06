import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { scanDirectory } from '../src/lib/secretScanner.js';

// Nội dung giả, ghép lúc chạy; test khẳng định nó KHÔNG BAO GIỜ xuất hiện trong kết quả.
const CONTENT = ['value', 'that', 'must', 'not', 'leak'].join('-');

let repo: string;
const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, stdio: 'ignore' });
const write = async (file: string, text: string) => {
  await mkdir(path.dirname(path.join(repo, file)), { recursive: true });
  await writeFile(path.join(repo, file), text);
};

beforeEach(async () => {
  repo = await realpath(await mkdtemp(path.join(tmpdir(), 'a11y-env-')));
});
afterEach(async () => {
  await rm(repo, { recursive: true, force: true });
});

describe('env-file-not-ignored', () => {
  it('reports .env files that git does not ignore, by name only', async () => {
    git('init');
    await write('apps/web/.env', `API_SECRET=${CONTENT}\n`);
    await write('apps/web/.env.production', `API_SECRET=${CONTENT}\n`);
    await write('apps/web/.env.example', 'API_SECRET=\n');

    const result = await scanDirectory(path.join(repo, 'apps/web'), repo);
    expect(result.envFilesChecked).toBe(2);
    expect(result.findings).toEqual([
      { file: '.env', line: 0, column: 0, kind: 'env-file-not-ignored', excerpt: '.env' },
      { file: '.env.production', line: 0, column: 0, kind: 'env-file-not-ignored', excerpt: '.env.production' },
    ]);
    expect(JSON.stringify(result)).not.toContain(CONTENT);
  });

  it('is clean when .gitignore covers the .env files', async () => {
    git('init');
    await write('.gitignore', '.env\n.env.*\n!.env.example\n');
    await write('apps/web/.env', `API_SECRET=${CONTENT}\n`);
    await write('apps/web/.env.local', `API_SECRET=${CONTENT}\n`);

    const result = await scanDirectory(path.join(repo, 'apps/web'), repo);
    expect(result).toMatchObject({ envFilesChecked: 2, findings: [] });
  });

  it('still reports a .env that is already tracked, even if .gitignore matches it', async () => {
    git('init');
    await write('.env', `API_SECRET=${CONTENT}\n`);
    git('add', '.env');
    await write('.gitignore', '.env\n');

    const { findings } = await scanDirectory(repo, repo);
    expect(findings.map((f) => [f.kind, f.file])).toEqual([['env-file-not-ignored', '.env']]);
  });

  it('reports with a note when the directory is not in a git repository', async () => {
    await write('.env', `API_SECRET=${CONTENT}\n`);
    const { findings } = await scanDirectory(repo, repo);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ kind: 'env-file-not-ignored', note: expect.stringContaining('git repository') });
  });

  it('does not follow links (a link can point at .env or outside the scanned folder)', async () => {
    git('init');
    await write('outside/secret.ts', `export const apiSecret = '${CONTENT}';\n`);
    await write('app/ok.ts', 'export const ok = true;\n');
    // junction: tạo được trên Windows không cần quyền admin; trên Linux là symlink thường.
    await symlink(path.join(repo, 'outside'), path.join(repo, 'app', 'linked'), 'junction');
    expect(await scanDirectory(path.join(repo, 'app'), repo)).toMatchObject({ filesScanned: 1, findings: [] });
  });
});
