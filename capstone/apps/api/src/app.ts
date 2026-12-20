import express, { type RequestHandler } from 'express';
import { requireUser } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

export interface AppDeps {
  /** Firebase Bearer guard (test truyền guard giả). */
  authGuard: RequestHandler;
}

/** Factory: mọi phụ thuộc được inject -> test bằng supertest không cần MongoDB/Firebase thật. */
export function createApp(deps: AppDeps) {
  const app = express();
  app.disable('x-powered-by');
  // Chỉ JSON nhỏ đi qua server; media đi thẳng lên Cloudinary (commit 6).
  app.use(express.json({ limit: '20kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 's3t-pulse-api' });
  });

  // Thử Bearer guard: trả lại danh tính đã xác minh.
  app.get('/api/v2/me', deps.authGuard, (req, res) => {
    const user = requireUser(req);
    res.json({ uid: user.uid, email: user.email ?? null, name: user.name ?? null });
  });

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}