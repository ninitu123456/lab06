import type { ReelCreate, ReelRecord, ReelSummary } from '../domain/reel.js';

export interface ReelRepository {
  list(): Promise<ReelSummary[]>;
  findById(id: string): Promise<ReelRecord | null>;
  create(input: ReelCreate & { posterUrl: string }, authorUid: string): Promise<ReelRecord>;
  remove(id: string): Promise<boolean>;
}