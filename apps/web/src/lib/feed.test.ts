import { describe, expect, it } from 'vitest';
import { mergePost, mergePosts } from './feed';
import type { Post } from '../types/post';

const makePost = (id: string, caption = `caption ${id}`): Post => ({
  _id: id,
  authorUid: 'uid-1',
  username: 'tu_test',
  caption,
  mediaUrl: 'https://picsum.photos/600/400',
  createdAt: '2026-12-12T03:00:00.000Z',
});

describe('mergePost (delta sync)', () => {
  it('prepends a new post to the top of the feed', () => {
    const feed = [makePost('a')];
    const next = mergePost(feed, makePost('b'));
    expect(next.map((post) => post._id)).toEqual(['b', 'a']);
  });

  it('ignores a duplicate _id (optimistic insert + Pusher echo)', () => {
    const feed = [makePost('a')];
    const next = mergePost(feed, makePost('a', 'echo from pusher'));
    expect(next).toBe(feed);
    expect(next).toHaveLength(1);
  });

  it('does not mutate the previous array', () => {
    const feed = [makePost('a')];
    mergePost(feed, makePost('b'));
    expect(feed).toHaveLength(1);
  });
});

describe('mergePosts (initial load)', () => {
  it('keeps realtime posts first and skips ids already present', () => {
    const realtime = [makePost('c')];
    const loaded = [makePost('c'), makePost('b'), makePost('a')];
    expect(mergePosts(realtime, loaded).map((post) => post._id)).toEqual(['c', 'b', 'a']);
  });
});