import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createImageVerifier, createPublicIdParser } from '../src/lib/uploadedImage.js';
import { createAuthGuard } from '../src/middleware/auth.js';
import { STORY_TTL_MS } from '../src/models/Story.js';
import { createInMemoryStoryRepository } from '../src/repositories/storyRepository.js';

const authGuard = createAuthGuard(async (token) => {
  if (token === 'token-tu') return { uid: 'uid-tu', name: 'tu_test' };
  throw new Error('invalid');
});

const MEDIA = 'https://res.cloudinary.com/test-cloud/image/upload/v1/evidence-feed/story.jpg';
const auth = { Authorization: 'Bearer token-tu' };

function setup() {
  // Đồng hồ giả: test tự "tua" thời gian thay vì chờ 24 giờ.
  let current = new Date('2026-12-16T08:00:00.000Z');
  const clock = () => current;
  const advance = (ms: number) => {
    current = new Date(current.getTime() + ms);
  };
  const publishStoryInserted = vi.fn(async () => {});
  const app = createApp({
    authGuard,
    resolveUsername: async (_uid, fallback) => fallback ?? 'anon',
    publishInserted: async () => {},
    publishStoryInserted,
    verifyUploadedImage: createImageVerifier(createPublicIdParser('test-cloud', 'evidence-feed'), async () => ({
      resource_type: 'image',
      format: 'jpg',
      bytes: 1_000,
    })),
    storyRepo: createInMemoryStoryRepository(clock),
    now: clock,
  });
  return { app, advance, clock, publishStoryInserted };
}

describe('/api/v2/stories', () => {
  it('401 without a Bearer token', async () => {
    const { app } = setup();
    const res = await request(app).post('/api/v2/stories').send({ mediaUrl: MEDIA });
    expect(res.status).toBe(401);
  });

  it('creates a story that expires exactly 24h later and publishes it once', async () => {
    const { app, clock, publishStoryInserted } = setup();
    const res = await request(app).post('/api/v2/stories').set(auth).send({ mediaUrl: MEDIA, caption: 'Sáng nay' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ username: 'tu_test', mediaUrl: MEDIA, caption: 'Sáng nay' });
    expect(new Date(res.body.expiresAt).getTime() - clock().getTime()).toBe(STORY_TTL_MS);
    expect(publishStoryInserted).toHaveBeenCalledTimes(1);
  });

  it('400 when mediaUrl is not from our Cloudinary', async () => {
    const { app } = setup();
    const res = await request(app).post('/api/v2/stories').set(auth).send({ mediaUrl: 'https://evil.example/x.jpg' });
    expect(res.status).toBe(400);
  });

  it('400 when the caption is longer than 150 characters', async () => {
    const { app } = setup();
    const res = await request(app).post('/api/v2/stories').set(auth).send({ mediaUrl: MEDIA, caption: 'a'.repeat(151) });
    expect(res.status).toBe(400);
  });

  it('a repeated clientRequestId returns the same story with 200', async () => {
    const { app, publishStoryInserted } = setup();
    const body = { mediaUrl: MEDIA, clientRequestId: randomUUID() };
    const first = await request(app).post('/api/v2/stories').set(auth).send(body);
    const second = await request(app).post('/api/v2/stories').set(auth).send(body);
    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body._id).toBe(first.body._id);
    expect(publishStoryInserted).toHaveBeenCalledTimes(1);
  });

  it('GET lists active stories newest first and hides them after 24h', async () => {
    const { app, advance } = setup();
    await request(app).post('/api/v2/stories').set(auth).send({ mediaUrl: MEDIA, caption: 'cũ' });
    advance(60 * 60 * 1000); // 1 giờ sau
    await request(app).post('/api/v2/stories').set(auth).send({ mediaUrl: MEDIA, caption: 'mới' });

    const active = await request(app).get('/api/v2/stories');
    expect(active.body.map((s: { caption: string }) => s.caption)).toEqual(['mới', 'cũ']);

    advance(23 * 60 * 60 * 1000 + 1); // story "cũ" vừa quá 24 giờ
    const later = await request(app).get('/api/v2/stories');
    expect(later.body.map((s: { caption: string }) => s.caption)).toEqual(['mới']);

    advance(60 * 60 * 1000); // story "mới" cũng hết hạn
    const empty = await request(app).get('/api/v2/stories');
    expect(empty.body).toEqual([]);
  });
});