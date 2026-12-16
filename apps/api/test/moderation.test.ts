import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createAuthGuard } from '../src/middleware/auth.js';
import { createInMemoryAuditLogRepository } from '../src/repositories/auditLogRepository.js';
import { createInMemoryPostRepository } from '../src/repositories/postRepository.js';
import { createInMemoryUserRepository } from '../src/repositories/userRepository.js';
import { createModerationService, RECONCILE_AFTER_MS } from '../src/services/moderation.js';

const MEDIA = 'https://res.cloudinary.com/test-cloud/image/upload/v1/evidence-feed/a.jpg';
const MISSING_ID = '665f00000000000000000000';

async function setup({ configured = true } = {}) {
  const posts = createInMemoryPostRepository();
  const audit = createInMemoryAuditLogRepository();
  const users = createInMemoryUserRepository();
  let skew = 0;
  const moderation = createModerationService(posts, audit, () => new Date(Date.now() + skew));
  for (const uid of ['mod', 'mod-2', 'member']) await users.upsertFromAuth({ uid });
  await users.grantRole('mod', 'moderator');
  await users.grantRole('mod-2', 'moderator');
  const post = await posts.create({ authorUid: 'author', username: 'author', caption: 'x', mediaUrl: MEDIA });
  const app = createApp({
    authGuard: createAuthGuard(async (token) => ({ uid: token })),
    resolveUsername: async () => 'x',
    publishInserted: async () => {},
    publishStoryInserted: async () => {},
    verifyUploadedImage: async () => {},
    postRepo: posts,
    ...(configured ? { userRepo: users, moderation } : {}),
  });
  const verify = (uid = 'mod', id = post._id) =>
    request(app).post(`/api/v2/posts/${id}/verify`).set('Authorization', `Bearer ${uid}`);
  return { app, posts, audit, users, moderation, post, verify, passTime: (ms: number) => (skew += ms) };
}

const outcomes = (rows: { outcome: string }[]) => rows.map((row) => row.outcome);
const silenceErrors = () => vi.spyOn(console, 'error').mockImplementation(() => {});
afterEach(() => vi.restoreAllMocks());

describe('POST /api/v2/posts/:id/verify — access', () => {
  it('401 without a token, 403 for a member, and neither changes anything', async () => {
    const { app, verify, posts, post, audit } = await setup();
    expect((await request(app).post(`/api/v2/posts/${post._id}/verify`)).status).toBe(401);
    expect((await verify('member')).status).toBe(403);
    expect((await posts.findById(post._id))?.verifiedAt).toBeUndefined();
    expect(audit.rows).toEqual([]);
  });

  it('503, never access, when PostgreSQL is missing or down', async () => {
    silenceErrors();
    expect((await (await setup({ configured: false })).verify()).status).toBe(503);
    const down = await setup();
    vi.spyOn(down.users, 'hasRole').mockRejectedValue(new Error('connection refused'));
    expect((await down.verify()).status).toBe(503);
    expect(down.audit.rows).toEqual([]);
  });

  it('400 for a malformed id, 404 for an unknown post', async () => {
    const { verify, audit } = await setup();
    expect((await verify('mod', 'not-an-id')).status).toBe(400);
    expect((await verify('mod', MISSING_ID)).status).toBe(404);
    expect(audit.rows).toEqual([]);
  });
});

describe('POST /api/v2/posts/:id/verify — two-database write', () => {
  it('verifies the post, records intent and result, and shows them in the audit log', async () => {
    const { app, verify, post } = await setup();
    const res = await verify();
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ alreadyVerified: false, post: { _id: post._id, verifiedAt: expect.any(String) } });

    const log = await request(app).get(`/api/v2/posts/${post._id}/audit-log`).set('Authorization', 'Bearer mod');
    expect(outcomes(log.body)).toEqual(['completed', 'requested']);
    expect(log.body[0]).toMatchObject({ actorUid: 'mod', targetId: post._id, action: 'verify' });
    expect((await request(app).get(`/api/v2/posts/${post._id}/audit-log`).set('Authorization', 'Bearer member')).status).toBe(403);
  });

  it('verifying again is harmless and adds nothing to the log', async () => {
    const { verify, audit } = await setup();
    await verify();
    expect((await verify('mod-2')).body.alreadyVerified).toBe(true);
    expect(audit.rows).toHaveLength(2);
  });

  it('two moderators at the same moment: one completes, the other is logged as failed', async () => {
    const { moderation, audit, post } = await setup();
    const results = await Promise.all([moderation.verifyPost(post._id, 'mod'), moderation.verifyPost(post._id, 'mod-2')]);
    expect(results.map((result) => result.alreadyVerified).sort()).toEqual([false, true]);
    expect(outcomes(audit.rows).sort()).toEqual(['completed', 'failed', 'requested', 'requested']);
  });

  it('PostgreSQL fails before the change: 503 and the post is untouched', async () => {
    silenceErrors();
    const { verify, audit, posts, post } = await setup();
    vi.spyOn(audit, 'append').mockRejectedValueOnce(new Error('connection refused'));
    expect((await verify()).status).toBe(503);
    expect((await posts.findById(post._id))?.verifiedAt).toBeUndefined();
  });

  it('PostgreSQL fails after the change: the verification stands and reconcile completes the log', async () => {
    silenceErrors();
    const { verify, audit, moderation, passTime } = await setup();
    const append = audit.append.bind(audit);
    vi.spyOn(audit, 'append').mockImplementationOnce(append).mockRejectedValueOnce(new Error('connection lost'));
    expect((await verify()).status).toBe(200);
    expect(outcomes(audit.rows)).toEqual(['requested']);

    expect(await moderation.reconcile()).toBe(0); // còn mới: có thể request vẫn đang chạy
    passTime(RECONCILE_AFTER_MS + 1_000);
    expect(await moderation.reconcile()).toBe(1);
    expect(outcomes(audit.rows)).toEqual(['requested', 'completed']);
    expect(await moderation.reconcile()).toBe(0);
  });

  it('one intent that cannot be checked does not block the others', async () => {
    silenceErrors();
    const { posts, audit, moderation, passTime, post } = await setup();
    const intent = (correlationId: string, targetId: string) =>
      audit.append({ correlationId, targetId, targetType: 'post', action: 'verify', outcome: 'requested', actorUid: 'mod' });
    await intent('broken', 'not-a-mongo-id');
    await intent('normal', post._id);
    const find = posts.findVerificationId.bind(posts);
    vi.spyOn(posts, 'findVerificationId').mockImplementation(async (id) => {
      if (id === 'not-a-mongo-id') throw new Error('CastError');
      return find(id);
    });
    passTime(RECONCILE_AFTER_MS + 1_000);
    expect(await moderation.reconcile()).toBe(1);
    expect(audit.rows.at(-1)).toMatchObject({ correlationId: 'normal', outcome: 'failed' });
  });

  it.each([
    ['did write', true, 'completed'],
    ['did not write', false, 'failed'],
  ])('MongoDB times out but %s: 503 now, reconcile records the truth', async (_what, applied, expected) => {
    silenceErrors();
    const { verify, posts, audit, moderation, passTime } = await setup();
    const markVerified = posts.markVerified.bind(posts);
    vi.spyOn(posts, 'markVerified').mockImplementationOnce(async (...args) => {
      if (applied) await markVerified(...args);
      throw new Error('socket timeout');
    });
    expect((await verify()).status).toBe(503);
    expect(outcomes(audit.rows)).toEqual(['requested']); // không đoán kết quả

    passTime(RECONCILE_AFTER_MS + 1_000);
    await moderation.reconcile();
    expect(outcomes(audit.rows)).toEqual(['requested', expected]);
  });
});
