import type { DossierRecord } from '../domain/dossier.js';
import type { DossierRepository } from './dossierRepository.js';

/** Bản in-memory cho test: id dạng 24 ký tự hex như ObjectId, thời gian inject được. */
export function createMemoryDossierRepository(now: () => Date = () => new Date()): DossierRepository {
  const store = new Map<string, DossierRecord>();
  let counter = 0;

  return {
    async list({ status }) {
      return [...store.values()]
        .filter((dossier) => !status || dossier.status === status)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b._id.localeCompare(a._id));
    },

    async findById(id) {
      return store.get(id) ?? null;
    },

    async create(input, authorUid) {
      counter += 1;
      const timestamp = now().toISOString();
      const record: DossierRecord = {
        _id: counter.toString(16).padStart(24, '0'),
        ...input,
        authorUid,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      store.set(record._id, record);
      return record;
    },

    async update(id, patch) {
      const current = store.get(id);
      if (!current) return null;
      const updated: DossierRecord = { ...current, ...patch, updatedAt: now().toISOString() };
      store.set(id, updated);
      return updated;
    },

    async remove(id) {
      return store.delete(id);
    },
  };
}