import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { derivePosterUrl } from '../src/domain/reel.js';
import { buildTestApp, TOKENS } from './helpers.js';

let app: ReturnType<typeof buildTestApp>['app'];

beforeEach(() => {
  ({ app } = buildTestApp());
});

const VIDEO_URL = 'https://res.cloudinary.com/test-cloud/video/upload/v1765600000/s3t-pulse/videos/clutch.mp4';

const frames = (count: number, fps = 60) =>
  Array.from({ length: count }, (_, i) => ({ t: i / fps, fps, recoilX: 0.25, recoilY: 1.5 }));

const reel = (overrides: object = {}) => ({
  title: 'Clutch 1v3 handcam',
  videoUrl: VIDEO_URL,
  width: 1080,
  height: 1920,
  durationSec: 30,
  telemetry: frames(10),
  ...overrides,
});

const post = (body: object, token: string = TOKENS.tu) =>
  request(app).post('/api/v2/reels').set('Authorization', `Bearer ${token}`).send(body);

describe('derivePosterUrl', () => {
  it('builds a Cloudinary first-frame jpg', () => {
    expect(derivePosterUrl(VIDEO_URL)).toBe(
      'https://res.cloudinary.com/test-cloud/video/upload/so_0,w_720,c_limit/v1765600000/s3t-pulse/videos/clutch.jpg',
    );
  });
});

describe('POST /api/v2/reels', () => {
  it('401 without a token', async () => {
    expect((await request(app).post('/api/v2/reels').send(reel())).status).toBe(401);
  });

  it('creates a reel with a derived poster and the author from the token', async () => {
    const res = await post(reel());
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      title: 'Clutch 1v3 handcam',
      authorUid: 'uid-tu',
      posterUrl: derivePosterUrl(VIDEO_URL),
      telemetry: frames(10),
    });
  });

  it('accepts a 50-second 60fps telemetry log (body far above the global 20kb limit)', async () => {
    const res = await post(reel({ durationSec: 50, telemetry: frames(3000) }));
    expect(res.status).toBe(201);
    expect(res.body.telemetry).toHaveLength(3000);
  });

  it('400 for more than 3600 frames, telemetry past the end, or a reel over 60 seconds', async () => {
    expect((await post(reel({ durationSec: 60, telemetry: frames(3601) }))).status).toBe(400);
    expect((await post(reel({ durationSec: 1, telemetry: frames(600) }))).status).toBe(400);
    expect((await post(reel({ durationSec: 61 }))).status).toBe(400);
  });

  it('400 for videos outside Cloudinary or image uploads', async () => {
    expect((await post(reel({ videoUrl: 'https://evil.example.com/v.mp4' }))).status).toBe(400);
    expect(
      (await post(reel({ videoUrl: 'https://res.cloudinary.com/test-cloud/image/upload/v1/a.jpg' }))).status,
    ).toBe(400);
  });

  it('sorts telemetry by time', async () => {
    const res = await post(
      reel({
        telemetry: [
          { t: 2, fps: 60, recoilX: 0, recoilY: 2 },
          { t: 1, fps: 60, recoilX: 0, recoilY: 1 },
        ],
      }),
    );
    expect(res.body.telemetry.map((f: { t: number }) => f.t)).toEqual([1, 2]);
  });
});

describe('GET /api/v2/reels', () => {
  it('lists reels without the heavy telemetry, detail includes it', async () => {
    const created = await post(reel());
    const list = await request(app).get('/api/v2/reels');
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0]).not.toHaveProperty('telemetry');

    const detail = await request(app).get(`/api/v2/reels/${created.body._id}`);
    expect(detail.body.telemetry).toHaveLength(10);
    expect((await request(app).get('/api/v2/reels/not-an-id')).status).toBe(404);
  });
});

describe('DELETE /api/v2/reels/:id', () => {
  it('only the author can delete', async () => {
    const created = await post(reel());
    const url = `/api/v2/reels/${created.body._id}`;
    expect((await request(app).delete(url).set('Authorization', `Bearer ${TOKENS.other}`)).status).toBe(403);
    expect((await request(app).delete(url).set('Authorization', `Bearer ${TOKENS.tu}`)).status).toBe(200);
    expect((await request(app).get(url)).status).toBe(404);
  });
});