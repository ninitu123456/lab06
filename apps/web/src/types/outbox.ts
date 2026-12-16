import { z } from 'zod';
import { ALLOWED_MEDIA_TYPES, MAX_MEDIA_BYTES } from './post';

/**
 * Trạng thái của một bài trong hàng đợi:
 * - pending: chờ mạng (hoặc chờ lượt gửi lại), app sẽ tự gửi
 * - syncing: đang gửi
 * - failed: app không tự gửi nữa, người dùng chọn Thử lại hoặc Huỷ
 * Gửi xong (synced) thì bài bị xoá khỏi hàng đợi nên không cần trạng thái riêng.
 */
export const OutboxStatusSchema = z.enum(['pending', 'syncing', 'failed']);
export type OutboxStatus = z.infer<typeof OutboxStatusSchema>;

// Dữ liệu đọc từ IndexedDB có thể do bản app cũ ghi ra -> cũng là biên dữ liệu, phải parse.
export const OutboxEntrySchema = z.object({
  clientRequestId: z.uuid(),
  authorUid: z.string().min(1),
  username: z.string().min(1),
  caption: z.string().trim().min(1).max(500),
  /** Có khi ảnh đã lên Cloudinary: lần gửi lại chỉ còn bước lưu bài. */
  mediaUrl: z.url().optional(),
  status: OutboxStatusSchema,
  attempts: z.number().int().nonnegative(),
  lastError: z.string().optional(),
  createdAt: z.iso.datetime(),
});
export type OutboxEntry = z.infer<typeof OutboxEntrySchema>;

/** Ảnh của bài chờ, để ở object store riêng: đọc danh sách bài không phải nạp hàng MB ảnh. */
export const OutboxMediaSchema = z.object({
  clientRequestId: z.uuid(),
  name: z.string().min(1),
  blob: z
    .instanceof(Blob)
    .refine((blob) => blob.size > 0 && blob.size <= MAX_MEDIA_BYTES, { error: 'Ảnh rỗng hoặc vượt quá 5MB' })
    .refine((blob) => (ALLOWED_MEDIA_TYPES as readonly string[]).includes(blob.type), {
      error: 'Chỉ nhận JPEG, PNG hoặc WebP',
    }),
});
