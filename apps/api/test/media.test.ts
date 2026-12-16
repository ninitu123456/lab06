import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createAuthGuard } from '../src/middleware/auth.js';

// Token giả: chỉ 'valid-token' được chấp nhận (thay cho Firebase Admin trong test).
const authGuard = createAuthGuard(async (token) => {
  if (token !== 'valid-token') throw new Error('invalid');
  return { uid: 'uid-1', email: 'tu@example.com', name: 'tu_test' };
});

const app = createApp({
  authGuard,
  resolveUsername: async () => 'tu_test',
  publishInserted: async () => {},
  publishStoryInserted: async () => {},
  verifyUploadedImage: async () => {},
});

const auth = { Authorization: 'Bearer valid-token' };
const jpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

describe('POST /api/v2/media/sign', () => {
  it('401 when the Bearer token is missing', async () => {
    const res = await request(app).post('/api/v2/media/sign').send({ mimeType: 'image/png', size: 1000 });
    expect(res.status).toBe(401);
  });

  it('401 when the Bearer token is invalid', async () => {
    const res = await request(app)
      .post('/api/v2/media/sign')
      .set('Authorization', 'Bearer forged')
      .send({ mimeType: 'image/png', size: 1000 });
    expect(res.status).toBe(401);
  });

  it('400 when the payload exceeds 5MB', async () => {
    const res = await request(app)
      .post('/api/v2/media/sign')
      .set(auth)
      .send({ mimeType: 'image/png', size: 5 * 1024 * 1024 + 1 });
    expect(res.status).toBe(400);
  });

  it('400 when the MIME type is not allowed', async () => {
    const res = await request(app)
      .post('/api/v2/media/sign')
      .set(auth)
      .send({ mimeType: 'application/x-msdownload', size: 1000 });
    expect(res.status).toBe(400);
  });

  it('200 returns signed params without leaking the API secret', async () => {
    const res = await request(app).post('/api/v2/media/sign').set(auth).send({ mimeType: 'image/webp', size: 1000 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      cloudName: 'test-cloud',
      apiKey: '111111111111111',
      folder: 'evidence-feed',
      allowedFormats: 'jpg,png,webp',
    });
    expect(res.body.signature).toMatch(/^[a-f0-9]{40,64}$/);
    expect(JSON.stringify(res.body)).not.toContain('test-secret-not-real');
  });
});

describe('POST /api/v2/media/avatar (Multer guard)', () => {
  it('401 without a token', async () => {
    const res = await request(app).post('/api/v2/media/avatar').attach('avatar', jpegBytes, {
      filename: 'a.jpg',
      contentType: 'image/jpeg',
    });
    expect(res.status).toBe(401);
  });

  it('400 when an executable masquerades as image/jpeg (magic bytes)', async () => {
    const fakeJpeg = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03]);
    const res = await request(app)
      .post('/api/v2/media/avatar')
      .set(auth)
      .attach('avatar', fakeJpeg, { filename: 'virus.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(400);
  });

  it('400 when the file exceeds 5MB (LIMIT_FILE_SIZE)', async () => {
    const big = Buffer.concat([jpegBytes, Buffer.alloc(5 * 1024 * 1024)]);
    const res = await request(app)
      .post('/api/v2/media/avatar')
      .set(auth)
      .attach('avatar', big, { filename: 'big.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('LIMIT_FILE_SIZE');
  });

  it('400 when the declared MIME is not allowed (fileFilter)', async () => {
    const res = await request(app)
      .post('/api/v2/media/avatar')
      .set(auth)
      .attach('avatar', Buffer.from('GIF89a'), { filename: 'a.gif', contentType: 'image/gif' });
    expect(res.status).toBe(400);
  });
});

describe('POST /api/v2/posts', () => {
  it('401 without a token', async () => {
    const res = await request(app)
      .post('/api/v2/posts')
      .send({ caption: 'x', mediaUrl: 'https://res.cloudinary.com/test-cloud/image/upload/evidence-feed/a.jpg' });
    expect(res.status).toBe(401);
  });

  it('400 when caption is empty', async () => {
    const res = await request(app)
      .post('/api/v2/posts')
      .set(auth)
      .send({ caption: '   ', mediaUrl: 'https://res.cloudinary.com/test-cloud/image/upload/evidence-feed/a.jpg' });
    expect(res.status).toBe(400);
  });
});