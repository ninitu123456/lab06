import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Post } from '../../src/models/Post.js';
import { supportsChangeStreams, watchPosts, type PostChangeStream } from '../../src/realtime/changeStream.js';
import { createDedupedPublisher } from '../../src/realtime/dedupedPublisher.js';
import { mongoPostRepository, type PostRecord } from '../../src/repositories/postRepository.js';

const newPost = () => ({
  authorUid: 'uid-tu',
  username: 'tu_test',
  caption: 'Bài realtime',
  mediaUrl: 'https://res.cloudinary.com/test-cloud/image/upload/v1/evidence-feed/a.jpg',
  clientRequestId: randomUUID(),
});

let stream: PostChangeStream | undefined;
async function watch() {
  const inserted = vi.fn<(post: PostRecord) => Promise<void>>(async () => {});
  const updated = vi.fn<(post: PostRecord) => Promise<void>>(async () => {});
  const publishInserted = createDedupedPublisher(inserted);
  stream = watchPosts({ onInserted: publishInserted, onUpdated: updated });
  await stream.ready;
  return { inserted, updated, publishInserted };
}

beforeAll(async () => {
  await mongoose.connect(process.env.MONGODB_URI!, { serverSelectionTimeoutMS: 5_000 });
  // Không bỏ qua trong im lặng: MongoDB standalone thì bộ test này phải báo đỏ.
  expect(supportsChangeStreams(await mongoose.connection.db!.admin().command({ hello: 1 }))).toBe(true);
});
afterEach(async () => {
  await stream?.stop();
  vi.restoreAllMocks();
});
afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

describe('post change stream (MongoDB replica set)', () => {
  it('reports a post written outside the API, as the full document clients expect', async () => {
    const { inserted } = await watch();
    const created = await mongoPostRepository.create(newPost());
    await vi.waitFor(() => expect(inserted).toHaveBeenCalledWith(created), { timeout: 5_000 });
  });

  it('does not repeat the event the route already sent', async () => {
    const { inserted, publishInserted } = await watch();
    const created = await mongoPostRepository.create(newPost());
    await publishInserted(created); // route
    const marker = await mongoPostRepository.create(newPost()); // khi bài này tới thì bài trước chắc chắn đã qua stream
    await vi.waitFor(() => expect(inserted).toHaveBeenCalledWith(marker), { timeout: 5_000 });
    expect(inserted.mock.calls.filter(([post]) => post._id === created._id)).toHaveLength(1);
  });

  it('sends the whole post after an update, without the internal correlation id', async () => {
    const created = await mongoPostRepository.create(newPost());
    const { updated } = await watch();
    await mongoPostRepository.markVerified(created._id, randomUUID(), new Date());
    await vi.waitFor(() => expect(updated).toHaveBeenCalledTimes(1), { timeout: 5_000 });
    const [post] = updated.mock.calls[0]!;
    expect(post).toMatchObject({ _id: created._id, caption: created.caption, verifiedAt: expect.any(String) });
    expect(post).not.toHaveProperty('verification');
  });

  it('skips a malformed document and keeps listening', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { inserted } = await watch();
    await Post.collection.insertOne({ note: 'không phải bài viết' });
    const created = await mongoPostRepository.create(newPost());
    await vi.waitFor(() => expect(inserted).toHaveBeenCalledWith(created), { timeout: 5_000 });
    expect(inserted).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledTimes(1);
  });
});
