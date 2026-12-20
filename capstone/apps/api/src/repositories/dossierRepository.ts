import type { DossierCreate, DossierPatch, DossierRecord, DossierStatus } from '../domain/dossier.js';

/** Route chỉ biết interface này -> chạy thật bằng Mongo, test bằng bản in-memory. */
export interface DossierRepository {
  list(filter: { status?: DossierStatus }): Promise<DossierRecord[]>;
  findById(id: string): Promise<DossierRecord | null>;
  create(input: DossierCreate, authorUid: string): Promise<DossierRecord>;
  update(id: string, patch: DossierPatch): Promise<DossierRecord | null>;
  remove(id: string): Promise<boolean>;
}