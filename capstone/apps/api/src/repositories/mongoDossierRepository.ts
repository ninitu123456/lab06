import type { DossierRecord } from '../domain/dossier.js';
import { DossierModel, type LeanDossier } from '../models/Dossier.js';
import type { DossierRepository } from './dossierRepository.js';

function toRecord(doc: LeanDossier): DossierRecord {
  return {
    _id: doc._id.toString(),
    title: doc.title,
    summary: doc.summary,
    status: doc.status,
    evidence: doc.evidence.map(({ id, label, mediaUrl }) => (mediaUrl ? { id, label, mediaUrl } : { id, label })),
    authorUid: doc.authorUid,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function createMongoDossierRepository(): DossierRepository {
  return {
    async list({ status }) {
      const docs = await DossierModel.find(status ? { status } : {})
        .sort({ updatedAt: -1 })
        .limit(100)
        .lean<LeanDossier[]>();
      return docs.map(toRecord);
    },

    async findById(id) {
      const doc = await DossierModel.findById(id).lean<LeanDossier>();
      return doc ? toRecord(doc) : null;
    },

    async create(input, authorUid) {
      const created = await DossierModel.create({ ...input, authorUid });
      return toRecord(created.toObject<LeanDossier>());
    },

    async update(id, patch) {
      // runValidators: maxlength/enum của schema vẫn áp dụng khi update.
      const doc = await DossierModel.findByIdAndUpdate(
        id,
        { $set: patch },
        { returnDocument: 'after', runValidators: true },
      ).lean<LeanDossier>();
      return doc ? toRecord(doc) : null;
    },

    async remove(id) {
      return (await DossierModel.findByIdAndDelete(id)) !== null;
    },
  };
}