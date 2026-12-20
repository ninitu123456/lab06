import { z } from 'zod';

export const DOSSIER_STATUSES = ['open', 'verified', 'archived'] as const;
export type DossierStatus = (typeof DOSSIER_STATUSES)[number];

/** Bằng chứng: ảnh phải nằm trên CDN Cloudinary (https), không nhận link tuỳ ý. */
export const EvidenceItemSchema = z.strictObject({
  id: z.string().min(1).max(200),
  label: z.string().trim().min(1).max(120),
  mediaUrl: z.url({ protocol: /^https$/, hostname: /^res\.cloudinary\.com$/ }).optional(),
});
export type EvidenceItem = z.infer<typeof EvidenceItemSchema>;

// Field gốc KHÔNG có default: Zod 4 vẫn áp default bên trong .partial() -> PATCH sẽ vô tình reset field.
const fields = {
  title: z.string().trim().min(3).max(140),
  summary: z.string().trim().max(2000),
  status: z.enum(DOSSIER_STATUSES),
  evidence: z.array(EvidenceItemSchema).max(10),
};

/** strictObject: field lạ (authorUid, _id, createdAt...) -> 400, chống mass assignment. */
export const DossierCreateSchema = z.strictObject({
  title: fields.title,
  summary: fields.summary.default(''),
  status: fields.status.default('open'),
  evidence: fields.evidence.default([]),
});
export type DossierCreate = z.infer<typeof DossierCreateSchema>;

export const DossierPatchSchema = z
  .strictObject(fields)
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, { error: 'Nothing to update' });
export type DossierPatch = z.infer<typeof DossierPatchSchema>;

export const DossierListQuerySchema = z.object({
  status: z.enum(DOSSIER_STATUSES).optional(),
});

/** Dạng trả về cho client (khớp DossierSchema bên web). */
export interface DossierRecord {
  _id: string;
  title: string;
  summary: string;
  status: DossierStatus;
  evidence: EvidenceItem[];
  authorUid: string;
  createdAt: string;
  updatedAt: string;
}