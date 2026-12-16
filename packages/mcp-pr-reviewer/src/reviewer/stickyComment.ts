import { z } from 'zod/v4';
import { COMMENT_MARKER } from './reviewTable.js';

const BOT_LOGIN = 'github-actions[bot]';
/** Giới hạn của GitHub là 65 536 ký tự. */
const MAX_COMMENT_CHARS = 60_000;
const PAGE_SIZE = 100;
const MAX_PAGES = 10;

const CommentsSchema = z.array(
  z.object({ id: z.number().int(), body: z.string().nullish(), user: z.object({ login: z.string() }).nullish() }),
);
const SavedSchema = z.object({ html_url: z.string() });

export interface CommentTarget {
  apiUrl: string;
  repository: string;
  token: string;
  pullNumber: number;
}

/**
 * Mỗi PR chỉ có một comment của bot: có rồi thì sửa, chưa có thì tạo.
 * Phải khớp cả dấu ẩn lẫn tác giả, vì ai cũng có thể dán dấu ẩn vào comment của họ.
 */
export async function publishStickyComment(target: CommentTarget, body: string): Promise<{ action: 'created' | 'updated'; url: string }> {
  if (!body.startsWith(COMMENT_MARKER)) throw new Error('Refusing to publish: this is not a review');
  if (body.length > MAX_COMMENT_CHARS) throw new Error('Refusing to publish: the review is too long');

  const { apiUrl, repository, token, pullNumber } = target;
  const send = async (method: 'GET' | 'POST' | 'PATCH', path: string, payload?: unknown): Promise<unknown> => {
    const res = await fetch(`${apiUrl}/repos/${repository}${path}`, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'mcp-pr-reviewer',
        Authorization: `Bearer ${token}`,
        ...(payload ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`GitHub answered HTTP ${res.status} for ${method} ${path}`);
    return res.json();
  };

  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const comments = CommentsSchema.parse(
      await send('GET', `/issues/${pullNumber}/comments?per_page=${PAGE_SIZE}&page=${page}`),
    );
    const mine = comments.find((item) => item.user?.login === BOT_LOGIN && item.body?.startsWith(COMMENT_MARKER));
    if (mine) {
      const saved = SavedSchema.parse(await send('PATCH', `/issues/comments/${mine.id}`, { body }));
      return { action: 'updated', url: saved.html_url };
    }
    if (comments.length < PAGE_SIZE) break;
  }
  const saved = SavedSchema.parse(await send('POST', `/issues/${pullNumber}/comments`, { body }));
  return { action: 'created', url: saved.html_url };
}
