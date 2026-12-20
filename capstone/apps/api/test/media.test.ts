import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { SIGNATURE_TTL_SECONDS } from '../src/lib/cloudinary.js';
import { buildTestApp, TEST_NOW_MS, TEST_SECRET, TOKENS } from './helpers.js';

const { app } = buildTestApp();

const b64 = (...values: number[]) =>
  Buffer.from(new Uint8Array([...values, ...new Array(16).fill(0)].slice(0, 16))).toString('base64');
const JPEG = b64(0xff, 0xd8, 0xff, 0xe0);
const MP4 = b64(0, 0, 0, 0x20, ...[...'ftypisom'].map((c) => c.charCodeAt(0)));
const EXE = b64(0x4d, 0x5a, 0x90, 0x00);

// supertest .send() nhận string | object (không nhận unknown).
const sign = (body: object, token: string = TOKENS.tu) =>
  request(app).post('/api/v2/media/sign').set('Authorization', `Bearer ${token}`).send(body);

describe('POST /api/v2/media/sign', () => {
  it('401 without a valid Bearer token', async () => {
    const res = await request(app).post('/api/v2/media/sign').send({ mimeType: 'image/jpeg', size: 10, magic: JPEG });
    expect(res.status).toBe(401);
    expect((await sign({ mimeType: 'image/jpeg', size: 10, magic: JPEG }, 'forged')).status).toBe(401);
  });

  it('signs an image into the images folder with a 1-hour ttl and never leaks the secret', async () => {
    const res = await sign({ mimeType: 'image/jpeg', size: 1000, magic: JPEG });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      cloudName: 'test-cloud',
      apiKey: '111111111111111',
      timestamp: TEST_NOW_MS / 1000,
      folder: 's3t-pulse/images',
      allowedFormats: 'jpg,png,webp',
      resourceType: 'image',
      ttl: SIGNATURE_TTL_SECONDS,
    });
    expect(res.body.signature).toMatch(/^[a-f0-9]{40,64}$/);
    expect(JSON.stringify(res.body)).not.toContain(TEST_SECRET);
  });

  it('signs a video into the videos folder', async () => {
    const res = await sign({ mimeType: 'video/mp4', size: 20 * 1024 * 1024, magic: MP4 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ folder: 's3t-pulse/videos', resourceType: 'video', allowedFormats: 'mp4,webm' });
  });

  it('400 when the size exceeds the limit for its kind', async () => {
    expect((await sign({ mimeType: 'image/jpeg', size: 5 * 1024 * 1024 + 1, magic: JPEG })).status).toBe(400);
    expect((await sign({ mimeType: 'video/mp4', size: 50 * 1024 * 1024 + 1, magic: MP4 })).status).toBe(400);
  });

  it('400 when an executable is disguised as a JPEG (magic bytes)', async () => {
    const res = await sign({ mimeType: 'image/jpeg', size: 1000, magic: EXE });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('does not match');
  });

  it('400 for MIME types outside the allow-list and for non-base64 headers', async () => {
    expect((await sign({ mimeType: 'image/gif', size: 1000, magic: JPEG })).status).toBe(400);
    expect((await sign({ mimeType: 'image/jpeg', size: 1000, magic: '%%%not-base64%%%' })).status).toBe(400);
  });
});