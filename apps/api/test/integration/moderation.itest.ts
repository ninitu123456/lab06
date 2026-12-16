import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase } from '../../src/lib/prisma.js';
import { Post } from '../../src/models/Post.js';
import { createPrismaAuditLogRepository } from '../../src/repositories/auditLogRepository.js';
import { mongoPostRepository } from '../../src/repositories/postRepository.js';
import { createModerationService, RECONCILE_AFTER_MS } from '../../src/services/moderation.js';

const db = createDatabase(process.env.DATABASE_URL!);
const audit = createPrismaAuditLogRepository(db);
const later = () => new Date(Date.now() + RECONCILE_AFTER_MS + 5_000);

beforeAll(async () => {
  await mongoose.connect(process.env.MONGODB_URI!, { serverSelectionTimeoutMS: 5_000 });
  await Post.deleteMany();
});
afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  await db.$disconnect();
});

const newPost = () =>
  mongoPostRepository.create({
    authorUid: 'uid-tu',
    username: 'tu_test',
    caption: 'Bài cần xác minh',
    mediaUrl: 'https://res.cloudinary.com/test-cloud/image/upload/v1/evidence-feed/a.jpg',
  });

describe('verification across real MongoDB and PostgreSQL', () => {
  it('10 moderators at once: one verification, every attempt accounted for', async () => {
    const service = createModerationService(mongoPostRepository, audit);
    const post = await newPost();
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => service.verifyPost(post._id, `uid-mod-${i}`)));
    expect(results.filter((result) => !result.alreadyVerified)).toHaveLength(1);

    const log = await service.history(post._id);
    const count = (outcome: string) => log.filter((row) => row.outcome === outcome).length;
    expect(count('completed')).toBe(1);
    expect(count('completed') + count('failed')).toBe(count('requested'));
  });

  it('a crash right after the MongoDB write is found and completed later', async () => {
    const post = await newPost();
    const correlationId = randomUUID();
    await audit.append({ correlationId, targetId: post._id, targetType: 'post', action: 'verify', outcome: 'requested', actorUid: 'uid-mod' });
    await mongoPostRepository.markVerified(post._id, correlationId, new Date());
    // Server chết ở đây, chưa kịp ghi kết quả. Tiến trình mới khởi động:
    await createModerationService(mongoPostRepository, audit, later).reconcile();
    expect((await audit.listByTarget(post._id, 10)).map((row) => row.outcome)).toEqual(['completed', 'requested']);
  });
});
