import express, { type RequestHandler } from 'express';
import { createMediaRouter } from './routes/media.js';
import { createPostsRouter, type PostsDeps } from './routes/posts.js';
import { createStoriesRouter, type StoriesDeps } from './routes/stories.js';
import { errorHandler } from './middleware/errorHandler.js';
import { mongoPostRepository } from './repositories/postRepository.js';
import { mongoStoryRepository } from './repositories/storyRepository.js';

export interface AppDeps extends Omit<PostsDeps, 'authGuard' | 'postRepo'> {
  authGuard: RequestHandler;
  publishStoryInserted: StoriesDeps['publishStoryInserted'];
  /** Mặc định dùng MongoDB; test truyền repo in-memory. */
  postRepo?: PostsDeps['postRepo'];
  storyRepo?: StoriesDeps['storyRepo'];
  /** Mặc định đồng hồ thật; test truyền đồng hồ giả. */
  now?: () => Date;
}

export function createApp(deps: AppDeps) {
  const app = express();
  app.disable('x-powered-by');
  // Chỉ JSON nhỏ đi qua server (metadata); binary đi thẳng lên Cloudinary.
  app.use(express.json({ limit: '10kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });
  app.use('/api/v2/media', createMediaRouter(deps.authGuard));
  app.use('/api/v2/posts', createPostsRouter({ ...deps, postRepo: deps.postRepo ?? mongoPostRepository }));
  app.use(
    '/api/v2/stories',
    createStoriesRouter({
      ...deps,
      storyRepo: deps.storyRepo ?? mongoStoryRepository,
      now: deps.now ?? (() => new Date()),
    }),
  );

  app.use(errorHandler);
  return app;
}