import { z } from 'zod';
import { PETITION_CHANNEL, SIGNATURE_EVENT } from '../domain/petition.js';
import type { Publisher } from '../lib/pusher.js';
import { PetitionModel } from '../models/Petition.js';

// Chỉ lấy field cần dùng từ change event: $inc sinh updateDescription.updatedFields.signatureCount.
const SignatureCountChangeSchema = z.object({
  operationType: z.literal('update'),
  documentKey: z.object({ _id: z.unknown() }),
  updateDescription: z.object({
    updatedFields: z.object({ signatureCount: z.number().int().nonnegative() }),
  }),
});

export interface SignatureCountEvent {
  id: string;
  signatureCount: number;
}

/** Hàm thuần (test được không cần DB): change event -> payload Pusher, hoặc null nếu không liên quan. */
export function toSignatureEvent(change: unknown): SignatureCountEvent | null {
  const parsed = SignatureCountChangeSchema.safeParse(change);
  if (!parsed.success) return null;
  return {
    id: String(parsed.data.documentKey._id),
    signatureCount: parsed.data.updateDescription.updatedFields.signatureCount,
  };
}

/**
 * Change stream: MongoDB đẩy mọi update đổi signatureCount (từ API này, từ instance khác, từ Atlas UI...)
 * -> 1 nguồn sự thật duy nhất cho real-time. Cần replica set (Atlas có sẵn).
 */
export function startPetitionStream(publisher: Publisher): () => Promise<void> {
  const stream = PetitionModel.watch([
    {
      $match: {
        operationType: 'update',
        'updateDescription.updatedFields.signatureCount': { $exists: true },
      },
    },
  ]);

  stream.on('change', (change: unknown) => {
    const event = toSignatureEvent(change);
    if (event) void publisher.publish(PETITION_CHANNEL, SIGNATURE_EVENT, event);
  });

  stream.on('error', (error: unknown) => {
    console.error(
      '[pulse-api] petition change stream stopped:',
      error instanceof Error ? error.message : error,
      '-> change streams need a replica set (MongoDB Atlas or mongod --replSet).',
    );
  });

  return () => stream.close();
}