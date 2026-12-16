import mongoose from 'mongoose';
import { env } from './env.js';
import { createApp } from './app.js';
import { createGeminiCaptionStreamer } from './lib/captionModel.js';
import { lookupImage } from './lib/cloudinary.js';
import { adminAuth } from './lib/firebaseAdmin.js';
import { createDatabase } from './lib/prisma.js';
import { createRedisRateLimiter } from './lib/rateLimiter.js';
import { createRedis } from './lib/redis.js';
import { pusher } from './lib/pusher.js';
import { createImageVerifier, createPublicIdParser } from './lib/uploadedImage.js';
import { createAuthGuard } from './middleware/auth.js';
import { supportsChangeStreams, watchPosts } from './realtime/changeStream.js';
import { createDedupedPublisher } from './realtime/dedupedPublisher.js';
import { createPrismaAuditLogRepository } from './repositories/auditLogRepository.js';
import { mongoPostRepository } from './repositories/postRepository.js';
import { createPrismaUserRepository } from './repositories/userRepository.js';
import { createModerationService, RECONCILE_AFTER_MS } from './services/moderation.js';

const authGuard = createAuthGuard(async (token) => {
  const decoded = await adminAuth.verifyIdToken(token);
  return { uid: decoded.uid, email: decoded.email, name: decoded.name as string | undefined };
});

const database = env.DATABASE_URL ? createDatabase(env.DATABASE_URL) : null;
if (!database) console.warn('[api] DATABASE_URL is not set: users and moderation are disabled');

const redis = env.REDIS_URL ? createRedis(env.REDIS_URL) : null;
if (redis) redis.connect().catch(() => {}); // lỗi đã được log ở listener; client tự nối lại, server không phải chờ
else console.warn('[api] REDIS_URL is not set: upload signing is not rate limited');

// Route và change stream dùng chung bộ phát này nên mỗi bài chỉ có một sự kiện 'inserted'.
const publishInserted = createDedupedPublisher(async (post) => {
  await pusher.trigger('posts', 'inserted', post);
});

const captionAssistant =
  env.GOOGLE_GENERATIVE_AI_API_KEY && redis
    ? {
        stream: createGeminiCaptionStreamer(env.GOOGLE_GENERATIVE_AI_API_KEY, env.GEMINI_MODEL),
        limiter: createRedisRateLimiter(redis, {
          name: 'caption',
          limit: env.CAPTION_LIMIT_PER_MINUTE,
          windowMs: 60_000,
        }),
      }
    : undefined;
if (!captionAssistant) {
  console.warn('[api] caption suggestions are disabled: set GOOGLE_GENERATIVE_AI_API_KEY and REDIS_URL to enable them');
}

const moderation = database
  ? createModerationService(mongoPostRepository, createPrismaAuditLogRepository(database))
  : undefined;

const app = createApp({
  allowedOrigins: env.WEB_ORIGIN,
  authGuard,
  userRepo: database ? createPrismaUserRepository(database) : undefined,
  moderation,
  captionAssistant,
  signLimiter: redis
    ? createRedisRateLimiter(redis, { name: 'sign', limit: env.UPLOAD_SIGN_LIMIT_PER_MINUTE, windowMs: 60_000 })
    : undefined,
  resolveUsername: async (uid, fallback) => {
    const record = await adminAuth.getUser(uid);
    return record.displayName ?? fallback ?? 'anonymous';
  },
  publishInserted,
  publishStoryInserted: async (story) => {
    await pusher.trigger('stories', 'inserted', story);
  },
  verifyUploadedImage: createImageVerifier(
    createPublicIdParser(env.CLOUDINARY_CLOUD_NAME, env.CLOUDINARY_FOLDER),
    (publicId) => lookupImage(publicId),
  ),
});

// Mongoose 8: không còn useNewUrlParser / useUnifiedTopology, không callback.
await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
console.log('[api] MongoDB connected');

if (!env.CHANGE_STREAM_ENABLED) {
  console.log('[api] change stream disabled (CHANGE_STREAM_ENABLED=false)');
} else if (supportsChangeStreams(await mongoose.connection.db!.admin().command({ hello: 1 }))) {
  watchPosts({
    onInserted: publishInserted,
    onUpdated: async (post) => {
      await pusher.trigger('posts', 'updated', post);
    },
  });
  console.log('[api] change stream on posts started');
} else {
  console.warn('[api] change stream unavailable: MongoDB is not a replica set, only posts created here are broadcast');
}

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