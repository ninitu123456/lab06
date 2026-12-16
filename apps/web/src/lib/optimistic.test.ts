import { describe, expect, it } from 'vitest';
import { applyOptimisticPost, mergePost, type FeedPost } from './feed';

const REQ = '7d444840-9dc0-41d4-a716-446655440000';

const real = (id: string, clientRequestId?: string): FeedPost => ({
  _id: id,
  authorUid: 'uid-1',
  username: 'tu_test',
  caption: `bài ${id}`,
  mediaUrl: 'https://res.cloudinary.com/demo/image/upload/v1/evidence-feed/a.jpg',
  createdAt: '2026-12-16T08:00:00.000Z',
  ...(clientRequestId ? { clientRequestId } : {}),
});

const temp: FeedPost = {
  ...real(`optimistic-${REQ}`, REQ),
  mediaUrl: 'blob:http://localhost/preview',
  pending: true,
};

describe('applyOptimisticPost (useOptimistic reducer)', () => {
  it('shows the temporary card on top while the post is being created', () => {
    const next = applyOptimisticPost([real('a')], temp);
    expect(next.map((p) => p._id)).toEqual([`optimistic-${REQ}`, 'a']);
    expect(next[0]?.pending).toBe(true);
  });

  it('hides the temporary card once the real post with the same clientRequestId is in state', () => {
    // Pusher echo tới TRƯỚC HTTP response: state gốc đã có bài thật -> React chạy lại reducer.
    const base = mergePost([real('a')], real('server-id', REQ));
    const next = applyOptimisticPost(base, temp);
    expect(next).toBe(base);
    expect(next.filter((p) => p.clientRequestId === REQ)).toHaveLength(1);
  });

  it('keeps the temporary card when other posts (different clientRequestId) arrive', () => {
    const base = [real('b', '11111111-1111-4111-8111-111111111111'), real('a')];
    expect(applyOptimisticPost(base, temp)).toHaveLength(3);
  });
});