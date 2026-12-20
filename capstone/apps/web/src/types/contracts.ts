import { z } from 'zod';

/** Hợp đồng dữ liệu dùng chung web <-> api. Mọi response/payload real-time phải qua các schema này. */

export const DOSSIER_STATUSES = ['open', 'verified', 'archived'] as const;
export type DossierStatus = (typeof DOSSIER_STATUSES)[number];

export const EvidenceItemSchema = z.object({
  id: z.string().min(1),
  label: z.string().trim().min(1).max(120),
  mediaUrl: z.url().optional(),
});
export type EvidenceItem = z.infer<typeof EvidenceItemSchema>;

export const DossierSchema = z.object({
  _id: z.string().min(1),
  title: z.string().trim().min(3).max(140),
  summary: z.string().trim().max(2000),
  status: z.enum(DOSSIER_STATUSES),
  evidence: z.array(EvidenceItemSchema),
  authorUid: z.string().min(1),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export const DossierListSchema = z.array(DossierSchema);
export type Dossier = z.infer<typeof DossierSchema>;

/** Dữ liệu form gửi lên POST/PATCH (khớp DossierCreateSchema của API). */
export const DossierInputSchema = DossierSchema.pick({ title: true, summary: true, status: true }).extend({
  evidence: z.array(EvidenceItemSchema).max(10),
});
export type DossierInput = z.infer<typeof DossierInputSchema>;

export const TelemetryFrameSchema = z.object({
  /** Giây tính từ đầu video. */
  t: z.number().min(0),
  fps: z.number().min(0).max(240),
  recoilX: z.number(),
  recoilY: z.number(),
});
export type TelemetryFrame = z.infer<typeof TelemetryFrameSchema>;

export const ReelSchema = z.object({
  _id: z.string().min(1),
  title: z.string().trim().min(1).max(120),
  videoUrl: z.url(),
  posterUrl: z.url(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  durationSec: z.number().positive(),
  telemetry: z.array(TelemetryFrameSchema).max(3600),
});
export const ReelListSchema = z.array(ReelSchema);
export type Reel = z.infer<typeof ReelSchema>;

/** Danh sách reel không kèm telemetry (tải nhanh); chi tiết mới có telemetry. */
export const ReelSummarySchema = ReelSchema.omit({ telemetry: true });
export const ReelSummaryListSchema = z.array(ReelSummarySchema);
export type ReelSummary = z.infer<typeof ReelSummarySchema>;

export const ReelInputSchema = ReelSchema.omit({ _id: true, posterUrl: true });
export type ReelInput = z.infer<typeof ReelInputSchema>;

export const PetitionSchema = z.object({
  _id: z.string().min(1),
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().max(2000),
  signatureCount: z.number().int().min(0),
  goal: z.number().int().positive(),
});
export const PetitionListSchema = z.array(PetitionSchema);
export type Petition = z.infer<typeof PetitionSchema>;

/** Payload Pusher `pulse-petitions` / `signature.count` (phát từ change stream). */
export const PetitionSignatureEventSchema = z.object({
  id: z.string().min(1),
  signatureCount: z.number().int().min(0),
});

export const MySignatureSchema = z.object({ signed: z.boolean() });

export const ApiErrorBodySchema = z.object({ error: z.string() });