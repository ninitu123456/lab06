import { z } from 'zod';

export const ALLOWED_MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_MEDIA_BYTES = 5 * 1024 * 1024;

// Phải khớp hợp đồng client (apps/web/src/types/media.ts).
export const SignRequestSchema = z.object({
  mimeType: z.enum(ALLOWED_MEDIA_TYPES),
  size: z.number().int().positive().max(MAX_MEDIA_BYTES),
});

export const CreatePostSchema = z.object({
  caption: z.string().trim().min(1).max(500),
  mediaUrl: z.url(),
});