import type { PetitionRecord, SignResult } from '../domain/petition.js';

export interface PetitionRepository {
  list(): Promise<PetitionRecord[]>;
  findById(id: string): Promise<PetitionRecord | null>;
  /** Ghi chữ ký (chặn trùng) rồi $inc bộ đếm. */
  sign(petitionId: string, uid: string): Promise<SignResult>;
  hasSigned(petitionId: string, uid: string): Promise<boolean>;
}