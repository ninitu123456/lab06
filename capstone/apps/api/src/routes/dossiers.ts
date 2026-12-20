import { Router, type RequestHandler } from 'express';
import {
  DossierCreateSchema,
  DossierListQuerySchema,
  DossierPatchSchema,
  type DossierRecord,
} from '../domain/dossier.js';
import { idParam } from '../lib/params.js';
import type { Publisher } from '../lib/pusher.js';
import { requireUser } from '../middleware/auth.js';
import { HttpError } from '../middleware/errorHandler.js';
import type { DossierRepository } from '../repositories/dossierRepository.js';

export const DOSSIER_CHANNEL = 'pulse-dossiers';
const OBJECT_ID = /^[a-f0-9]{24}$/i;

interface DossierRouterDeps {
  repo: DossierRepository;
  authGuard: RequestHandler;
  publisher: Publisher;
}

export function createDossierRouter({ repo, authGuard, publisher }: DossierRouterDeps) {
  const router = Router();

  // id sai định dạng cũng là 404 (không lộ cấu trúc DB, không để Mongoose ném CastError 500).
  async function findOr404(id: string): Promise<DossierRecord> {
    const dossier = OBJECT_ID.test(id) ? await repo.findById(id) : null;
    if (!dossier) throw new HttpError(404, 'Dossier not found');
    return dossier;
  }

  async function findOwned(id: string, uid: string): Promise<DossierRecord> {
    const dossier = await findOr404(id);
    if (dossier.authorUid !== uid) throw new HttpError(403, 'Only the author can change this dossier');
    return dossier;
  }

  // Đọc: public.
  router.get('/', async (req, res) => {
    const { status } = DossierListQuerySchema.parse(req.query);
    res.json(await repo.list(status ? { status } : {}));
  });

  router.get('/:id', async (req, res) => {
    res.json(await findOr404(idParam(req)));
  });

  // Ghi: phải có Firebase Bearer token; authorUid lấy từ token, KHÔNG từ body.
  router.post('/', authGuard, async (req, res) => {
    const user = requireUser(req);
    const input = DossierCreateSchema.parse(req.body);
    const created = await repo.create(input, user.uid);
    await publisher.publish(DOSSIER_CHANNEL, 'dossier.created', { id: created._id });
    res.status(201).json(created);
  });

  router.patch('/:id', authGuard, async (req, res) => {
    const user = requireUser(req);
    const dossier = await findOwned(idParam(req), user.uid);
    const patch = DossierPatchSchema.parse(req.body);
    const updated = await repo.update(dossier._id, patch);
    if (!updated) throw new HttpError(404, 'Dossier not found');
    await publisher.publish(DOSSIER_CHANNEL, 'dossier.updated', { id: updated._id });
    res.json(updated);
  });

  router.delete('/:id', authGuard, async (req, res) => {
    const user = requireUser(req);
    const dossier = await findOwned(idParam(req), user.uid);
    await repo.remove(dossier._id);
    await publisher.publish(DOSSIER_CHANNEL, 'dossier.deleted', { id: dossier._id });
    res.json({ ok: true, id: dossier._id });
  });

  return router;
}