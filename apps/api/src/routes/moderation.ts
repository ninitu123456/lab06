import { Router, type RequestHandler } from 'express';
import { PostIdSchema } from '../lib/schemas.js';
import { HttpError } from '../middleware/errorHandler.js';
import type { ModerationService } from '../services/moderation.js';

export interface ModerationDeps {
  authGuard: RequestHandler;
  requireModerator: RequestHandler;
  /** Không có khi chưa cấu hình PostgreSQL. */
  moderation?: ModerationService;
}

export function createModerationRouter({ authGuard, requireModerator, moderation }: ModerationDeps) {
  const router = Router();
  const service = () => {
    if (!moderation) throw new HttpError(503, 'Moderation is not configured');
    return moderation;
  };

  // POST /api/v2/posts/:id/verify — gọi lại trên bài đã xác minh là vô hại (alreadyVerified: true).
  router.post('/:id/verify', authGuard, requireModerator, async (req, res) => {
    res.json(await service().verifyPost(PostIdSchema.parse(req.params.id), req.user!.uid));
  });

  // GET /api/v2/posts/:id/audit-log — lịch sử kiểm duyệt của một bài, mới nhất trước.
  router.get('/:id/audit-log', authGuard, requireModerator, async (req, res) => {
    res.json(await service().history(PostIdSchema.parse(req.params.id)));
  });

  return router;
}
