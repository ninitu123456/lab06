import mongoose, { Schema, type Types } from 'mongoose';
import { DOSSIER_STATUSES, type DossierStatus } from '../domain/dossier.js';

const EvidenceSchema = new Schema(
  {
    id: { type: String, required: true },
    label: { type: String, required: true, maxlength: 120 },
    mediaUrl: { type: String },
  },
  { _id: false },
);

const DossierSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 140 },
    summary: { type: String, default: '', maxlength: 2000 },
    status: { type: String, enum: [...DOSSIER_STATUSES], default: 'open', index: true },
    evidence: { type: [EvidenceSchema], default: [] },
    authorUid: { type: String, required: true, index: true },
  },
  { timestamps: true },
);

/** Dạng document sau .lean() (object thuần, không phải Mongoose Document). */
export interface LeanDossier {
  _id: Types.ObjectId;
  title: string;
  summary: string;
  status: DossierStatus;
  evidence: Array<{ id: string; label: string; mediaUrl?: string | null }>;
  authorUid: string;
  createdAt: Date;
  updatedAt: Date;
}

export const DossierModel = mongoose.model('Dossier', DossierSchema);