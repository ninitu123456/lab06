import { describe, expect, it } from 'vitest';
import { withQueuedPosts } from './feed';
import type { QueuedPost } from './outboxEngine';
import type { Post } from '../types/post';

const ID = '7d444840-9dc0-41d4-a716-446655440000';
const queued = (over: Partial<QueuedPost> = {}): QueuedPost => ({
  clientRequestId: ID,
  authorUid: 'uid-tu',
  username: 'tu_test',
  caption: 'Bài chờ',
  status: 'pending',
  attempts: 0,
  createdAt: '2026-12-16T08:00:00.000Z',
  previewUrl: 'blob:http://localhost/preview',
  ...over,
});
const post: Post = {
  _id: 'a',
  authorUid: 'uid-tu',
  username: 'tu_test',
  caption: 'Bài thật',
  mediaUrl: 'https://res.cloudinary.com/demo/image/upload/v1/evidence-feed/a.jpg',
  createdAt: '2026-12-16T07:00:00.000Z',
};

describe('withQueuedPosts', () => {
  it('puts a waiting post on top, marked as queued', () => {
    const [card, real] = withQueuedPosts([post], [queued()]);
    expect(card).toMatchObject({ _id: `optimistic-${ID}`, pending: true, queued: true });
    expect(real).toBe(post);
  });

  it('never leaves a failed post as a stuck card in the feed', () => {
    expect(withQueuedPosts([post], [queued({ status: 'failed' })])).toEqual([post]);
  });

  it('drops the queued card once the real post is in the feed', () => {
    const saved = { ...post, clientRequestId: ID };
    expect(withQueuedPosts([saved], [queued()])).toEqual([saved]);
  });

  it('keeps the queued card when another author happens to use the same clientRequestId', () => {
    const other = { ...post, authorUid: 'uid-an', clientRequestId: ID };
    expect(withQueuedPosts([other], [queued()])).toHaveLength(2);
  });
});
