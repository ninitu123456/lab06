import mongoose from 'mongoose';
import { env } from './env.js';
import { createApp } from './app.js';
import { adminAuth } from './lib/firebaseAdmin.js';
import { createDatabase } from './lib/prisma.js';
import { pusher } from './lib/pusher.js';
import { createAuthGuard } from './middleware/auth.js';
import { createPrismaAuditLogRepository } from './repositories/auditLogRepository.js';
import { mongoPostRepository } from './repositories/postRepository.js';
import { createPrismaUserRepository } from './repositories/userRepository.js';
import { createModerationService, RECONCILE_AFTER_MS } from './services/moderation.js';

const authGuard = createAuthGuard(async (token) => {
  const decoded = await adminAuth.verifyIdToken(token);
  return { uid: decoded.uid, email: decoded.email, name: decoded.name as string | undefined };
});

const cloudinaryPrefix = `https://res.cloudinary.com/${env.CLOUDINARY_CLOUD_NAME}/image/upload/`;

const database = env.DATABASE_URL ? createDatabase(env.DATABASE_URL) : null;
if (!database) console.warn('[api] DATABASE_URL is not set: users and moderation are disabled');

const moderation = database
  ? createModerationService(mongoPostRepository, createPrismaAuditLogRepository(database))
  : undefined;

const app = createApp({
  authGuard,
  userRepo: database ? createPrismaUserRepository(database) : undefined,
  moderation,
  resolveUsername: async (uid, fallback) => {
    const record = await adminAuth.getUser(uid);
    return record.displayName ?? fallback ?? 'anonymous';
  },
  publishInserted: async (post) => {
    await pusher.trigger('posts', 'inserted', post);
  },
  publishStoryInserted: async (story) => {
    await pusher.trigger('stories', 'inserted', story);
  },
  isAllowedMediaUrl: (url) =>
    url.startsWith(cloudinaryPrefix) && url.includes(`/${env.CLOUDINARY_FOLDER}/`),
});

// Mongoose 8: không còn useNewUrlParser / useUnifiedTopology, không callback.
await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
console.log('[api] MongoDB connected');

// Ghi bù nhật ký cho các lần kiểm duyệt bị ngắt giữa chừng: lúc khởi động và định kỳ.
if (moderation) {
  const reconcile = () =>
    moderation.reconcile().then(
      (count) => {
        if (count > 0) console.warn(`[api] reconciled ${count} interrupted moderation request(s)`);
      },
      (error: unknown) => console.error('[api] moderation reconcile failed:', error),
    );
  void reconcile();
  setInterval(() => void reconcile(), RECONCILE_AFTER_MS).unref();
}

// Bind 127.0.0.1: chỉ máy local truy cập được (Vite proxy /api -> đây).
app.listen(env.PORT, '127.0.0.1', () => {
  console.log(`[api] listening on http://127.0.0.1:${env.PORT}`);
});