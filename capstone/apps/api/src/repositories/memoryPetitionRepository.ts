import type { PetitionRecord } from '../domain/petition.js';
import type { PetitionRepository } from './petitionRepository.js';

/** Bản in-memory cho test. sign() không có await ở giữa -> kiểm tra + ghi là nguyên tử như unique index. */
export function createMemoryPetitionRepository(seed: PetitionRecord[] = []): PetitionRepository {
  const petitions = new Map(seed.map((petition) => [petition._id, { ...petition }]));
  const signatures = new Set<string>();

  return {
    async list() {
      return [...petitions.values()];
    },

    async findById(id) {
      return petitions.get(id) ?? null;
    },

    async sign(petitionId, uid) {
      const petition = petitions.get(petitionId);
      if (!petition) return { status: 'not_found' };
      const key = `${petitionId}:${uid}`;
      if (signatures.has(key)) return { status: 'duplicate' };
      signatures.add(key);
      const updated = { ...petition, signatureCount: petition.signatureCount + 1 };
      petitions.set(petitionId, updated);
      return { status: 'signed', petition: updated };
    },

    async hasSigned(petitionId, uid) {
      return signatures.has(`${petitionId}:${uid}`);
    },
  };
}