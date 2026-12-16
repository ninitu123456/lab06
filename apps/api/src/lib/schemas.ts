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
  // UUID do client sinh cho mỗi lần đăng (idempotency + ghép card optimistic).
  clientRequestId: z.uuid().optional(),
});

// Bản nháp để AI viết lại. Ngắn quá thì model phải tự bịa nội dung.
export const CaptionDraftSchema = z.object({ draft: z.string().trim().min(10).max(500) });

/** _id của MongoDB trên URL. */
export const PostIdSchema = z.string().regex(/^[0-9a-f]{24}$/i, { error: 'Invalid post id' });

// Story: ảnh bắt buộc, caption ngắn không bắt buộc (HW1).
export const CreateStorySchema = z.object({
  mediaUrl: z.url(),
  caption: z.string().trim().max(150).optional(),
  clientRequestId: z.uuid().optional(),
});