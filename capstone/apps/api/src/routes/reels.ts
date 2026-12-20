import { Router, type RequestHandler } from 'express';
import { derivePosterUrl, ReelCreateSchema, type ReelRecord } from '../domain/reel.js';
import { idParam } from '../lib/params.js';
import { requireUser } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import type { ReelRepository } from '../repositories/reelRepository.js';

const OBJECT_ID = /^[a-f0-9]{24}$/i;

interface ReelRouterDeps {
  repo: ReelRepository;
  authGuard: RequestHandler;
}

export function createReelRouter({ repo, authGuard }: ReelRouterDeps) {
  const router = Router();

  async function findOr404(id: string): Promise<ReelRecord> {
    const reel = OBJECT_ID.test(id) ? await repo.findById(id) : null;
    if (!reel) throw new HttpError(404, 'Reel not found');
    return reel;
  }

  router.get('/', async (_req, res) => {
    res.json(await repo.list());
  });

  router.get('/:id', async (req, res) => {
    res.json(await findOr404(idParam(req)));
  });

  // Video đã nằm trên Cloudinary (signed upload); ở đây chỉ lưu metadata + telemetry.
  router.post('/', authGuard, async (req, res) => {
    const user = requireUser(req);
    const input = ReelCreateSchema.parse(req.body);
    const telemetry = [...input.telemetry].sort((a, b) => a.t - b.t);
    const created = await repo.create(
      { ...input, telemetry, posterUrl: derivePosterUrl(input.videoUrl) },
      user.uid,
    );
    res.status(201).json(created);
  });

  router.delete('/:id', authGuard, async (req, res) => {
    const user = requireUser(req);
    const reel = await findOr404(idParam(req));
    if (reel.authorUid !== user.uid) throw new HttpError(403, 'Only the author can delete this reel');
    await repo.remove(reel._id);
    res.json({ ok: true, id: reel._id });
  });

  return router;
}