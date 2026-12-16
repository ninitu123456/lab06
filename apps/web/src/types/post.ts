import { z } from 'zod';

// Hợp đồng dữ liệu Post (Part 2, Slide 23) — dùng chung cho
// response REST lẫn payload real-time từ Pusher.
export const PostSchema = z.object({
  _id: z.string().min(1),
  authorUid: z.string().min(1),
  username: z.string().min(1),
  caption: z.string(),
  mediaUrl: z.url(),
  // HW1: UUID client sinh khi đăng; server trả lại để client bỏ card optimistic tương ứng.
  clientRequestId: z.uuid().optional(),
  createdAt: z.iso.datetime(),
});

export const PostListSchema = z.array(PostSchema);

export type Post = z.infer<typeof PostSchema>;

export const ALLOWED_MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_MEDIA_BYTES = 5 * 1024 * 1024;

// Validate dữ liệu lấy ra từ native FormData trước khi gửi.
export const ComposerSchema = z.object({
  caption: z
    .string()
    .trim()
    .min(1, { error: 'Caption không được để trống' })
    .max(500, { error: 'Caption tối đa 500 ký tự' }),
  media: z
    .instanceof(File, { error: 'Hãy chọn một ảnh' })
    .refine((file) => file.size > 0, { error: 'Hãy chọn một ảnh' })
    .refine((file) => file.size <= MAX_MEDIA_BYTES, { error: 'Ảnh vượt quá 5MB' })
    .refine((file) => (ALLOWED_MEDIA_TYPES as readonly string[]).includes(file.type), {
      error: 'Chỉ nhận JPEG, PNG hoặc WebP',
    }),
});