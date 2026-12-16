import { createServer } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { COMMENT_MARKER } from '../src/reviewer/reviewTable.js';
import { publishStickyComment } from '../src/reviewer/stickyComment.js';
import { listen } from './helpers.js';

interface Comment {
  id: number;
  body: string;
  user: { login: string };
}
const BOT = { login: 'github-actions[bot]' };
let close = async () => {};
afterEach(() => close());

/** API comment giả có lưu trạng thái. */
async function fakeGitHub(comments: Comment[]) {
  const requests: string[] = [];
  const api = await listen(
    createServer((req, res) => {
      const { pathname, searchParams } = new URL(req.url ?? '', 'http://x');
      requests.push(`${req.method} ${pathname}`);
      let body = '';
      req.on('data', (chunk: Buffer) => (body += chunk.toString()));
      req.on('end', () => {
        const reply = (value: unknown) => res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(value));
        if (req.method === 'GET') {
          const page = Number(searchParams.get('page'));
          reply(comments.slice((page - 1) * 100, page * 100));
          return;
        }
        const text = (JSON.parse(body) as { body: string }).body;
        const id = Number(pathname.split('/').at(-1));
        const existing = req.method === 'PATCH' ? comments.find((item) => item.id === id) : undefined;
        if (existing) existing.body = text;
        else comments.push({ id: 1_000 + comments.length, body: text, user: BOT });
        reply({ html_url: 'https://github.com/owner/repo/pull/7#issuecomment-1' });
      });
    }),
  );
  close = api.close;
  const publish = (body: string) =>
    publishStickyComment({ apiUrl: api.url, repository: 'owner/repo', token: 'fake', pullNumber: 7 }, body);
  return { publish, requests };
}

describe('publishStickyComment', () => {
  it('creates one comment, then keeps updating that same comment', async () => {
    const comments: Comment[] = [{ id: 1, body: 'LGTM', user: { login: 'an' } }];
    const { publish } = await fakeGitHub(comments);
    expect((await publish(`${COMMENT_MARKER} lần 1`)).action).toBe('created');
    expect((await publish(`${COMMENT_MARKER} lần 2`)).action).toBe('updated');
    expect(comments.map((item) => item.body)).toEqual(['LGTM', `${COMMENT_MARKER} lần 2`]);
  });

  it('never edits a comment of somebody else that carries the marker', async () => {
    const comments: Comment[] = [{ id: 1, body: `${COMMENT_MARKER} giả mạo`, user: { login: 'mallory' } }];
    const { publish } = await fakeGitHub(comments);
    expect((await publish(`${COMMENT_MARKER} thật`)).action).toBe('created');
    expect(comments[0]?.body).toContain('giả mạo');
  });

  it('finds its comment on a later page', async () => {
    const comments: Comment[] = Array.from({ length: 150 }, (_, id) => ({ id, body: 'x', user: { login: 'an' } }));
    comments.push({ id: 777, body: `${COMMENT_MARKER} cũ`, user: BOT });
    const { publish } = await fakeGitHub(comments);
    expect((await publish(`${COMMENT_MARKER} mới`)).action).toBe('updated');
  });

  it('only touches comments of the pull request', async () => {
    const { publish, requests } = await fakeGitHub([]);
    await publish(`${COMMENT_MARKER} x`);
    expect(requests.every((item) => /^(GET|POST) \/repos\/owner\/repo\/issues\/7\/comments$/.test(item))).toBe(true);
  });

  it.each(['không phải review', `${COMMENT_MARKER}${'x'.repeat(60_001)}`])('refuses to publish anything else', async (body) => {
    const { publish, requests } = await fakeGitHub([]);
    await expect(publish(body)).rejects.toThrow('Refusing to publish');
    expect(requests).toEqual([]);
  });
});
