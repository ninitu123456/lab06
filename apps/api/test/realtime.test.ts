import { describe, expect, it, vi } from 'vitest';
import { supportsChangeStreams } from '../src/realtime/changeStream.js';
import { createDedupedPublisher } from '../src/realtime/dedupedPublisher.js';
import type { PostRecord } from '../src/repositories/postRepository.js';

const post = (over: Partial<PostRecord> = {}): PostRecord => ({
  _id: '665f00000000000000000001',
  authorUid: 'uid-tu',
  username: 'tu_test',
  caption: 'x',
  mediaUrl: 'https://res.cloudinary.com/test-cloud/image/upload/v1/evidence-feed/a.jpg',
  clientRequestId: '7d444840-9dc0-41d4-a716-446655440000',
  createdAt: '2026-12-17T00:00:00.000Z',
  updatedAt: '2026-12-17T00:00:00.000Z',
  ...over,
});

describe('createDedupedPublisher', () => {
  it('sends one event when the route and the change stream report the same post together', async () => {
    const send = vi.fn(async () => {});
    const publish = createDedupedPublisher(send);
    await Promise.all([publish(post()), publish(post())]);
    await publish(post());
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('lets the second reporter deliver when the first attempt failed', async () => {
    const send = vi.fn(async () => {}).mockRejectedValueOnce(new Error('pusher down'));
    const publish = createDedupedPublisher(send);
    const [first, second] = await Promise.allSettled([publish(post()), publish(post())]);
    expect([first.status, second.status]).toEqual(['rejected', 'fulfilled']);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('treats the same clientRequestId from two authors, and posts without one, as different posts', async () => {
    const send = vi.fn(async () => {});
    const publish = createDedupedPublisher(send);
    await publish(post());
    await publish(post({ authorUid: 'uid-an' }));
    await publish(post({ _id: 'a', clientRequestId: undefined }));
    await publish(post({ _id: 'b', clientRequestId: undefined }));
    expect(send).toHaveBeenCalledTimes(4);
  });
});

describe('supportsChangeStreams', () => {
  it.each([
    ['replica set', { setName: 'rs0' }, true],
    ['sharded cluster', { msg: 'isdbgrid' }, true],
    ['standalone server', { isWritablePrimary: true }, false],
  ])('%s', (_name, hello, expected) => {
    expect(supportsChangeStreams(hello)).toBe(expected);
  });
});
