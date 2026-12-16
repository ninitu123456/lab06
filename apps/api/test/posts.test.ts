import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createAuthGuard } from '../src/middleware/auth.js';
import { createInMemoryPostRepository } from '../src/repositories/postRepository.js';

const authGuard = createAuthGuard(async (token) => {
  if (token === 'token-tu') return { uid: 'uid-tu', name: 'tu_test' };
  if (token === 'token-an') return { uid: 'uid-an', name: 'an_test' };
  throw new Error('invalid');
});

const MEDIA = 'https://res.cloudinary.com/test-cloud/image/upload/v1/evidence-feed/a.jpg';

function setup() {
  const publishInserted = vi.fn(async () => {});
  const app = createApp({
    authGuard,
    resolveUsername: async (_uid, fallback) => fallback ?? 'anon',
    publishInserted,
    publishStoryInserted: async () => {},
    verifyUploadedImage: async () => {},
    postRepo: createInMemoryPostRepository(),
  });
  return { app, publishInserted };
}

describe('POST /api/v2/posts — idempotency (clientRequestId)', () => {
  it('creates a post (201), echoes clientRequestId and publishes it once', async () => {
    const { app, publishInserted } = setup();
    const clientRequestId = randomUUID();
    const res = await request(app)
      .post('/api/v2/posts')
      .set('Authorization', 'Bearer token-tu')
      .send({ caption: 'Bằng chứng', mediaUrl: MEDIA, clientRequestId });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ caption: 'Bằng chứng', username: 'tu_test', clientRequestId });
    expect(publishInserted).toHaveBeenCalledTimes(1);
  });

  it('a repeated request (double-submit) returns the SAME post with 200 and does not publish again', async () => {
    const { app, publishInserted } = setup();
    const body = { caption: 'Bấm 2 lần', mediaUrl: MEDIA, clientRequestId: randomUUID() };
    const first = await request(app).post('/api/v2/posts').set('Authorization', 'Bearer token-tu').send(body);
    const second = await request(app).post('/api/v2/posts').set('Authorization', 'Bearer token-tu').send(body);

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body._id).toBe(first.body._id);
    expect(publishInserted).toHaveBeenCalledTimes(1);

    const list = await request(app).get('/api/v2/posts');
    expect(list.body).toHaveLength(1);
  });

  it('the same clientRequestId from two different users creates two posts', async () => {
    const { app } = setup();
    const clientRequestId = randomUUID();
    const a = await request(app).post('/api/v2/posts').set('Authorization', 'Bearer token-tu').send({ caption: 'A', mediaUrl: MEDIA, clientRequestId });
    const b = await request(app).post('/api/v2/posts').set('Authorization', 'Bearer token-an').send({ caption: 'B', mediaUrl: MEDIA, clientRequestId });
    expect(a.status).toBe(201);
    expect(b.status).toBe(201);
    expect(a.body._id).not.toBe(b.body._id);
  });

  it('400 when clientRequestId is not a UUID', async () => {
    const { app } = setup();
    const res = await request(app)
      .post('/api/v2/posts')
      .set('Authorization', 'Bearer token-tu')
      .send({ caption: 'x', mediaUrl: MEDIA, clientRequestId: 'not-a-uuid' });
    expect(res.status).toBe(400);
  });

  it('GET returns the newest posts first', async () => {
    const { app } = setup();
    await request(app).post('/api/v2/posts').set('Authorization', 'Bearer token-tu').send({ caption: 'cũ', mediaUrl: MEDIA });
    await request(app).post('/api/v2/posts').set('Authorization', 'Bearer token-tu').send({ caption: 'mới', mediaUrl: MEDIA });
    const res = await request(app).get('/api/v2/posts');
    expect(res.body.map((p: { caption: string }) => p.caption)).toEqual(['mới', 'cũ']);
  });
});

describe('POST /api/v2/media/sign — contract Slide 30', () => {
  it('returns ttl: 3600 together with the signature', async () => {
    const { app } = setup();
    const res = await request(app)
      .post('/api/v2/media/sign')
      .set('Authorization', 'Bearer token-tu')
      .send({ mimeType: 'image/png', size: 1000 });
    expect(res.status).toBe(200);
    expect(res.body.ttl).toBe(3600);
  });
});