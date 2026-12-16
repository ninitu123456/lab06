/**
 * Log bằng chứng của Bonus A2 (`npm run evidence`): gọi API thật qua HTTP với PostgreSQL, MongoDB và Redis thật.
 * Chỉ giả phần dịch vụ ngoài: token Firebase, và Pusher được thay bằng mảng `events`.
 */
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createDatabase } from '../src/lib/prisma.js';
import { createRedisRateLimiter } from '../src/lib/rateLimiter.js';
import { createRedis } from '../src/lib/redis.js';
import { seedRoles } from '../src/lib/roles.js';
import { createAuthGuard } from '../src/middleware/auth.js';
import { watchPosts, type PostChangeStream } from '../src/realtime/changeStream.js';
import { createDedupedPublisher } from '../src/realtime/dedupedPublisher.js';
import { createPrismaAuditLogRepository } from '../src/repositories/auditLogRepository.js';
import { mongoPostRepository } from '../src/repositories/postRepository.js';
import { createPrismaUserRepository } from '../src/repositories/userRepository.js';
import { createModerationService } from '../src/services/moderation.js';

const OUT = path.resolve(process.cwd(), '../../docs/evidence/bonus-a2-polyglot-db');
const MEDIA = 'https://res.cloudinary.com/test-cloud/image/upload/v1/evidence-feed/a.jpg';
const PEOPLE: Record<string, { uid: string; email: string; name: string }> = {
  'token-author': { uid: 'uid-author', email: 'author@example.com', name: 'Tác giả' },
  'token-mod': { uid: 'uid-mod', email: 'mod@example.com', name: 'Kiểm duyệt viên' },
};

const db = createDatabase(process.env.DATABASE_URL!);
const redis = createRedis(process.env.REDIS_URL!);
const users = createPrismaUserRepository(db);
const events: { event: string; id: string; verifiedAt?: string }[] = [];
const publishInserted = createDedupedPublisher(async (post) => {
  events.push({ event: 'inserted', id: post._id });
});
const app = createApp({
  authGuard: createAuthGuard(async (token) => {
    const person = PEOPLE[token];
    if (!person) throw new Error('invalid token');
    return person;
  }),
  userRepo: users,
  moderation: createModerationService(mongoPostRepository, createPrismaAuditLogRepository(db)),
  signLimiter: createRedisRateLimiter(redis, { name: `evidence-${randomUUID()}`, limit: 20, windowMs: 60_000 }),
  resolveUsername: async (_uid, fallback) => fallback ?? 'anonymous',
  publishInserted,
  publishStoryInserted: async () => {},
  verifyUploadedImage: async () => {},
});

let stream: PostChangeStream;
beforeAll(async () => {
  mkdirSync(OUT, { recursive: true });
  await Promise.all([mongoose.connect(process.env.MONGODB_URI!), redis.connect(), seedRoles(db)]);
  stream = watchPosts({
    onInserted: publishInserted,
    onUpdated: async (post) => {
      events.push({ event: 'updated', id: post._id, verifiedAt: post.verifiedAt });
    },
  });
  await stream.ready;
});
afterAll(async () => {
  await stream.stop();
  await mongoose.connection.dropDatabase();
  await Promise.all([mongoose.disconnect(), redis.close(), db.$disconnect()]);
});

const as = (token: string) => ({ Authorization: `Bearer ${token}` });
const json = (value: unknown) => JSON.stringify(value, null, 2);

it('moderation flow across the two databases', async () => {
  const lines: string[] = [];
  const log = (title: string, res: request.Response) => lines.push(`$ ${title}`, `HTTP ${res.status}`, json(res.body), '');

  const created = await request(app)
    .post('/api/v2/posts')
    .set(as('token-author'))
    .send({ caption: 'Bài cần xác minh', mediaUrl: MEDIA, clientRequestId: randomUUID() });
  expect(created.status).toBe(201);
  const id = String(created.body._id);
  log('POST /api/v2/posts  (tác giả)  -> MongoDB', created);

  const denied = await request(app).post(`/api/v2/posts/${id}/verify`).set(as('token-mod'));
  expect(denied.status).toBe(403);
  log('POST /api/v2/posts/:id/verify  (đã đăng nhập, chưa có vai trò moderator trong PostgreSQL)', denied);

  await users.grantRole('uid-mod', 'moderator');
  const verified = await request(app).post(`/api/v2/posts/${id}/verify`).set(as('token-mod'));
  expect(verified.body).toMatchObject({ alreadyVerified: false, post: { _id: id } });
  log('POST /api/v2/posts/:id/verify  (sau khi gán vai trò moderator)  -> PostgreSQL + MongoDB', verified);

  const history = await request(app).get(`/api/v2/posts/${id}/audit-log`).set(as('token-mod'));
  expect(history.body).toHaveLength(2);
  log('GET /api/v2/posts/:id/audit-log  (mới nhất trước)', history);

  await vi.waitFor(() => expect(events.some((item) => item.event === 'updated')).toBe(true), { timeout: 5_000 });
  expect(events.filter((item) => item.event === 'inserted')).toHaveLength(1);
  lines.push('Sự kiện gửi tới Pusher (route và change stream cùng báo bài mới, chỉ phát 1 lần; "updated" đến từ change stream):', json(events), '');
  writeFileSync(path.join(OUT, 'moderation-flow.txt'), lines.join('\n'));
});

it('rate limit on signing', async () => {
  const lines = ['22 lần POST /api/v2/media/sign liên tiếp của cùng một người, giới hạn 20 lần / 60 giây (Redis thật)', ''];
  const statuses: number[] = [];
  for (let i = 1; i <= 22; i += 1) {
    const res = await request(app).post('/api/v2/media/sign').set(as('token-author')).send({ mimeType: 'image/png', size: 1000 });
    statuses.push(res.status);
    const refused = res.status === 429 ? `  Retry-After: ${res.headers['retry-after']}  ${JSON.stringify(res.body)}` : '';
    lines.push(`#${String(i).padStart(2)}  HTTP ${res.status}${refused}`);
  }
  expect(statuses).toEqual([...Array<number>(20).fill(200), 429, 429]);
  const other = await request(app).post('/api/v2/media/sign').set(as('token-mod')).send({ mimeType: 'image/png', size: 1000 });
  expect(other.status).toBe(200);
  lines.push('', `Người khác cùng lúc: HTTP ${other.status}`, '');
  writeFileSync(path.join(OUT, 'rate-limit-429.txt'), lines.join('\n'));
});
