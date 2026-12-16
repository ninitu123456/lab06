import { createServer, type IncomingMessage } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGitHubReader } from '../src/lib/github.js';
import { connect, listen } from './helpers.js';

const pull = { number: 7, title: 'Thêm nút chia sẻ', changed_files: 2, head: { sha: 'abc' }, base: { sha: 'def', ref: 'main' } };
const change = (filename: string) => ({ filename, status: 'modified', additions: 1, deletions: 0, patch: '@@ -1 +1,2 @@\n a\n+b' });

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(cleanups.splice(0).map((close) => close()));
});

/** GitHub API giả, nhưng là HTTP server thật để kiểm tra đúng request được gửi đi. */
async function fakeGitHub(answer: (path: string) => { status?: number; body: unknown }) {
  const requests: Pick<IncomingMessage, 'method' | 'url' | 'headers'>[] = [];
  const api = await listen(
    createServer((req, res) => {
      requests.push({ method: req.method, url: req.url, headers: req.headers });
      const { status = 200, body } = answer(req.url ?? '');
      res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
    }),
  );
  cleanups.push(api.close);
  const token = ['test', 'token', 'value'].join('-');
  const client = await connect({ github: createGitHubReader({ apiUrl: api.url, repository: 'owner/repo', token }) });
  cleanups.push(() => client.close());
  const call = (pull_number: unknown) => client.callTool({ name: 'get_pr_diff', arguments: { pull_number } });
  return { call, requests, token };
}

describe('get_pr_diff', () => {
  it('reads the pull request with GET requests only, always from the configured repository', async () => {
    const { call, requests, token } = await fakeGitHub((path) => ({
      body: path.includes('/files') ? [change('src/a.ts'), change('package-lock.json')] : pull,
    }));
    const result = await call(7);
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toMatchObject({
      pull_number: 7,
      base_ref: 'main',
      head_sha: 'abc',
      files: [{ path: 'src/a.ts', truncated: false }],
      skipped: [{ path: 'package-lock.json', reason: 'lockfile' }],
    });
    expect(requests.every((item) => item.method === 'GET' && item.url?.startsWith('/repos/owner/repo/pulls/7'))).toBe(true);
    expect(requests[0]?.headers.authorization).toBe(`Bearer ${token}`);
  });

  it('follows pagination but stops at 300 files', async () => {
    const { call, requests } = await fakeGitHub((path) => ({
      body: path.includes('/files') ? Array.from({ length: 100 }, (_, i) => change(`src/${i}.ts`)) : pull,
    }));
    await call(7);
    expect(requests.filter((item) => item.url?.includes('/files'))).toHaveLength(3);
  });

  it.each([401, 404, 500])('turns HTTP %i into a readable error without the token', async (status) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { call, token } = await fakeGitHub(() => ({ status, body: { message: 'nope' } }));
    const result = await call(7);
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result)).toContain(`HTTP ${status}`);
    expect(JSON.stringify(result)).not.toContain(token);
  });

  it('reports an answer with the wrong shape instead of passing it on', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { call } = await fakeGitHub(() => ({ body: { hello: 'world' } }));
    expect((await call(7)).isError).toBe(true);
  });

  it.each(['7/../../other', -1, 1.5])('refuses %s as a pull request number without calling GitHub', async (value) => {
    const { call, requests } = await fakeGitHub(() => ({ body: pull }));
    const result = await call(value).catch(() => ({ isError: true }));
    expect(result.isError).toBe(true);
    expect(requests).toHaveLength(0);
  });
});
