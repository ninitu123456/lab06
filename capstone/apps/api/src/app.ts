import express, { type RequestHandler } from 'express';
import type { SignMedia } from './lib/cloudinary.js';
import type { Publisher } from './lib/pusher.js';
import { requireUser } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import type { DossierRepository } from './repositories/dossierRepository.js';
import type { PetitionRepository } from './repositories/petitionRepository.js';
import type { ReelRepository } from './repositories/reelRepository.js';
import { createDossierRouter } from './routes/dossiers.js';
import { createMediaRouter } from './routes/media.js';
import { createPetitionRouter } from './routes/petitions.js';
import { createReelRouter } from './routes/reels.js';

export interface AppDeps {
  /** Firebase Bearer guard (test truyền guard giả). */
  authGuard: RequestHandler;
  /** Ký upload Cloudinary (test truyền signer với secret giả). */
  signMedia: SignMedia;
  /** Gửi sự kiện real-time. */
  publisher: Publisher;
  /** Lưu trữ hồ sơ (Mongo khi chạy thật, in-memory khi test). */
  dossiers: DossierRepository;
  /** Lưu trữ petition + chữ ký. */
  petitions: PetitionRepository;
  /** Lưu trữ reel + telemetry. */
  reels: ReelRepository;
}

/** Factory: mọi phụ thuộc được inject -> test bằng supertest không cần MongoDB/Firebase/Cloudinary/Pusher thật. */
export function createApp(deps: AppDeps) {
  const app = express();
  app.disable('x-powered-by');

  // Telemetry 60fps x 60s ~ 180KB: chỉ route reels được nới giới hạn body.
  // Parser này chạy trước -> parser 20kb phía dưới thấy body đã được đọc và bỏ qua.
  app.use('/api/v2/reels', express.json({ limit: '300kb' }));
  // Mọi route còn lại: chỉ JSON nhỏ đi qua server; binary đi thẳng lên Cloudinary.
  app.use(express.json({ limit: '20kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 's3t-pulse-api' });
  });

  // Thử Bearer guard: trả lại danh tính đã xác minh.
  app.get('/api/v2/me', deps.authGuard, (req, res) => {
    const user = requireUser(req);
    res.json({ uid: user.uid, email: user.email ?? null, name: user.name ?? null });
  });

  app.use('/api/v2/media', createMediaRouter(deps.authGuard, deps.signMedia));
  app.use(
    '/api/v2/dossiers',
    createDossierRouter({ repo: deps.dossiers, authGuard: deps.authGuard, publisher: deps.publisher }),
  );
  app.use('/api/v2/petitions', createPetitionRouter({ repo: deps.petitions, authGuard: deps.authGuard }));
  app.use('/api/v2/reels', createReelRouter({ repo: deps.reels, authGuard: deps.authGuard }));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}