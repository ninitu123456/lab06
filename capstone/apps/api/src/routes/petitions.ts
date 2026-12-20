import { Router, type RequestHandler } from 'express';
import type { PetitionRecord } from '../domain/petition.js';
import { idParam } from '../lib/params.js';
import { requireUser } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import type { PetitionRepository } from '../repositories/petitionRepository.js';

const OBJECT_ID = /^[a-f0-9]{24}$/i;

interface PetitionRouterDeps {
  repo: PetitionRepository;
  authGuard: RequestHandler;
}

export function createPetitionRouter({ repo, authGuard }: PetitionRouterDeps) {
  const router = Router();

  async function findOr404(id: string): Promise<PetitionRecord> {
    const petition = OBJECT_ID.test(id) ? await repo.findById(id) : null;
    if (!petition) throw new HttpError(404, 'Petition not found');
    return petition;
  }

  router.get('/', async (_req, res) => {
    res.json(await repo.list());
  });

  router.get('/:id', async (req, res) => {
    res.json(await findOr404(idParam(req)));
  });

  // Người dùng hiện tại đã ký chưa (để khoá nút sau khi tải lại trang).
  router.get('/:id/signatures/me', authGuard, async (req, res) => {
    const user = requireUser(req);
    const petition = await findOr404(idParam(req));
    res.json({ signed: await repo.hasSigned(petition._id, user.uid) });
  });

  // Ký: uid lấy từ Firebase token. Sự kiện real-time do change stream phát, không phát ở đây.
  router.post('/:id/signatures', authGuard, async (req, res) => {
    const user = requireUser(req);
    const id = idParam(req);
    if (!OBJECT_ID.test(id)) throw new HttpError(404, 'Petition not found');

    const result = await repo.sign(id, user.uid);
    if (result.status === 'not_found') throw new HttpError(404, 'Petition not found');
    if (result.status === 'duplicate') throw new HttpError(409, 'You have already signed this petition');
    res.status(201).json(result.petition);
  });

  return router;
}