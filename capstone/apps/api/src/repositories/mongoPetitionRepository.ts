import { DEFAULT_PETITION, type PetitionRecord } from '../domain/petition.js';
import { PetitionModel, SignatureModel, type LeanPetition } from '../models/Petition.js';
import type { PetitionRepository } from './petitionRepository.js';

function toRecord(doc: LeanPetition): PetitionRecord {
  return {
    _id: doc._id.toString(),
    title: doc.title,
    description: doc.description,
    goal: doc.goal,
    signatureCount: doc.signatureCount,
  };
}

const isDuplicateKeyError = (error: unknown) =>
  typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;

/** Gọi 1 lần sau khi connect: đảm bảo unique index đã tồn tại TRƯỚC khi nhận chữ ký, và có petition mặc định. */
export async function prepareMongoPetitions(): Promise<void> {
  await SignatureModel.syncIndexes();
  const { slug, ...fields } = DEFAULT_PETITION;
  await PetitionModel.updateOne({ slug }, { $setOnInsert: { slug, ...fields } }, { upsert: true });
}

export function createMongoPetitionRepository(): PetitionRepository {
  return {
    async list() {
      const docs = await PetitionModel.find().sort({ createdAt: 1 }).limit(50).lean<LeanPetition[]>();
      return docs.map(toRecord);
    },

    async findById(id) {
      const doc = await PetitionModel.findById(id).lean<LeanPetition>();
      return doc ? toRecord(doc) : null;
    },

    async sign(petitionId, uid) {
      if (!(await PetitionModel.exists({ _id: petitionId }))) return { status: 'not_found' };

      try {
        await SignatureModel.create({ petitionId, uid });
      } catch (error) {
        if (isDuplicateKeyError(error)) return { status: 'duplicate' };
        throw error;
      }

      // $inc nguyên tử phía server: không đọc-sửa-ghi -> không mất lượt khi nhiều người ký cùng lúc.
      const doc = await PetitionModel.findByIdAndUpdate(
        petitionId,
        { $inc: { signatureCount: 1 } },
        { returnDocument: 'after' },
      ).lean<LeanPetition>();
      return doc ? { status: 'signed', petition: toRecord(doc) } : { status: 'not_found' };
    },

    async hasSigned(petitionId, uid) {
      return (await SignatureModel.exists({ petitionId, uid })) !== null;
    },
  };
}