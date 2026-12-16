import express, { type RequestHandler } from 'express';
import type { RateLimiter } from './lib/rateLimiter.js';
import { createCaptionsRouter, type CaptionAssistant } from './routes/captions.js';
import { createMediaRouter } from './routes/media.js';
import { createModerationRouter } from './routes/moderation.js';
import { createPostsRouter, type PostsDeps } from './routes/posts.js';
import { createStoriesRouter, type StoriesDeps } from './routes/stories.js';
import { createCors } from './middleware/cors.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createRequireRole } from './middleware/requireRole.js';
import { securityHeaders } from './middleware/securityHeaders.js';
import { createSyncUser, withUserSync } from './middleware/syncUser.js';
import { mongoPostRepository } from './repositories/postRepository.js';
import { mongoStoryRepository } from './repositories/storyRepository.js';
import type { UserRepository } from './repositories/userRepository.js';
import type { ModerationService } from './services/moderation.js';

export interface AppDeps extends Omit<PostsDeps, 'authGuard' | 'postRepo'> {
  authGuard: RequestHandler;
  /** Các origin của web được gọi API từ trình duyệt. Không khai báo thì từ chối mọi request có Origin. */
  allowedOrigins?: readonly string[];
  publishStoryInserted: StoriesDeps['publishStoryInserted'];
  /** Mặc định dùng MongoDB; test truyền repo in-memory. */
  postRepo?: PostsDeps['postRepo'];
  storyRepo?: StoriesDeps['storyRepo'];
  /** Không có (chưa cấu hình PostgreSQL) thì bỏ qua việc đồng bộ user. */
  userRepo?: UserRepository;
  /** Không có thì các route kiểm duyệt trả 503. */
  moderation?: ModerationService;
  /** Không có (chưa cấu hình Redis) thì không giới hạn số lần xin chữ ký upload. */
  signLimiter?: RateLimiter;
  /** Không có (chưa cấu hình Gemini hoặc Redis) thì gợi ý mô tả trả 503. */
  captionAssistant?: CaptionAssistant;
  /** Mặc định đồng hồ thật; test truyền đồng hồ giả. */
  now?: () => Date;
}

export function createApp(deps: AppDeps) {
  const authGuard = deps.userRepo ? withUserSync(deps.authGuard, createSyncUser(deps.userRepo)) : deps.authGuard;
  const app = express();
  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(createCors(deps.allowedOrigins ?? []));
  // Chỉ JSON nhỏ đi qua server (metadata); binary đi thẳng lên Cloudinary.
  app.use(express.json({ limit: '10kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });
  app.use('/api/v2/media', createMediaRouter(authGuard, deps.signLimiter));
  app.use('/api/v2/captions', createCaptionsRouter(authGuard, deps.captionAssistant));
  app.use('/api/v2/posts', createPostsRouter({ ...deps, authGuard, postRepo: deps.postRepo ?? mongoPostRepository }));
  app.use(
    '/api/v2/posts',
    createModerationRouter({
      authGuard,
      requireModerator: createRequireRole(deps.userRepo, 'moderator'),
      moderation: deps.moderation,
    }),
  );
  app.use(
    '/api/v2/stories',
    createStoriesRouter({
      ...deps,
      authGuard,
      storyRepo: deps.storyRepo ?? mongoStoryRepository,
      now: deps.now ?? (() => new Date()),
    }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}