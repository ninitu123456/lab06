import { z } from 'zod';
import { ALLOWED_MEDIA_TYPES, MAX_MEDIA_BYTES } from './post';

// ---- Bước 1: Client -> Express 5 (POST /api/v2/media/sign) ----
// Chỉ gửi METADATA của file (MIME + byte size), KHÔNG gửi binary.
export const SignRequestSchema = z.object({
  mimeType: z.enum(ALLOWED_MEDIA_TYPES),
  size: z.number().int().positive().max(MAX_MEDIA_BYTES),
});
export type SignRequest = z.infer<typeof SignRequestSchema>;

// Express 5 trả về tham số đã ký. API Secret KHÔNG BAO GIỜ nằm trong response này.
export const SignResponseSchema = z.object({
  cloudName: z.string().min(1),
  apiKey: z.string().min(1),
  timestamp: z.number().int().positive(),
  signature: z.string().regex(/^[a-f0-9]{40,64}$/, { error: 'Chữ ký không hợp lệ' }),
  folder: z.string().min(1),
  allowedFormats: z.string().min(1),
  // HW1 (Slide 30): thời gian sống của chữ ký, tính bằng giây (tối đa 1 giờ).
  ttl: z.number().int().positive().max(3600),
});
export type SignResponse = z.infer<typeof SignResponseSchema>;

// ---- Bước 2: Client -> Cloudinary (upload trực tiếp, bỏ qua server) ----
export const CloudinaryUploadResultSchema = z.object({
  public_id: z.string().min(1),
  secure_url: z.url(),
  bytes: z.number().int().nonnegative(),
  format: z.string(),
  width: z.number().int().optional(),
  height: z.number().int().optional(),
});
export type CloudinaryUploadResult = z.infer<typeof CloudinaryUploadResultSchema>;

// ---- Bước 3: Client -> Express 5 (POST /api/v2/posts) ----
// Chỉ gửi JSON nhẹ: caption + CDN URL bất biến. Không còn binary đi qua Node.
export const CreatePostSchema = z.object({
  caption: z.string().trim().min(1).max(500),
  mediaUrl: z.url(),
  // HW1: chống double-submit (server trả lại bài cũ nếu id đã dùng).
  clientRequestId: z.uuid().optional(),
});
export type CreatePostPayload = z.infer<typeof CreatePostSchema>;