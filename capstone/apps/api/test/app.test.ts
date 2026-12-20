import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createCloudinarySigner } from '../src/lib/cloudinary.js';
import { createSafePublisher } from '../src/lib/pusher.js';
import { createAuthGuard } from '../src/middleware/auth.js';

// Guard giả: chỉ 'token-tu' hợp lệ (thay cho Firebase Admin trong test).
const authGuard = createAuthGuard(async (token) => {
  if (token !== 'token-tu') throw new Error('invalid');
  return { uid: 'uid-tu', email: 'tu@example.com', name: 'tu_test' };
});

const app = createApp({
  authGuard,
  signMedia: createCloudinarySigner({ cloudName: 'c', apiKey: 'k', apiSecret: 'not-a-real-secret', folder: 's3t-pulse' }),
  publisher: createSafePublisher(async () => {}),
});

describe('s3t-pulse-api', () => {
  it('GET /api/health is public', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, service: 's3t-pulse-api' });
  });

  it('401 without a Bearer token', async () => {
    const res = await request(app).get('/api/v2/me');
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Missing Bearer token' });
  });

  it('401 with an invalid token', async () => {
    const res = await request(app).get('/api/v2/me').set('Authorization', 'Bearer forged');
    expect(res.status).toBe(401);
  });

  it('200 with the verified identity for a valid token', async () => {
    const res = await request(app).get('/api/v2/me').set('Authorization', 'Bearer token-tu');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ uid: 'uid-tu', email: 'tu@example.com', name: 'tu_test' });
  });

  it('unknown routes return JSON 404, not an HTML page', async () => {
    const res = await request(app).get('/api/v2/nope');
    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/json/);
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('malformed JSON is a 400 client error', async () => {
    const res = await request(app)
      .post('/api/v2/me')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Malformed JSON body' });
  });
});