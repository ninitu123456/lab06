import { z } from 'zod';
import { ALLOWED_MEDIA_TYPES, MAX_MEDIA_BYTES } from './post';

// Hợp đồng Story (HW1) — khớp response của GET/POST /api/v2/stories và payload Pusher 'stories/inserted'.
export const StorySchema = z.object({
  _id: z.string().min(1),
  authorUid: z.string().min(1),
  username: z.string().min(1),
  mediaUrl: z.url(),
  caption: z.string().optional(),
  clientRequestId: z.uuid().optional(),
  // Mốc hết hạn (lúc đăng + 24 giờ). Client dùng để ẩn story mà không cần gọi lại API.
  expiresAt: z.iso.datetime(),
  createdAt: z.iso.datetime(),
});

export const StoryListSchema = z.array(StorySchema);

export type Story = z.infer<typeof StorySchema>;

// Body của POST /api/v2/stories (ảnh đã lên Cloudinary qua pipeline signed upload).
export const CreateStorySchema = z.object({
  mediaUrl: z.url(),
  caption: z.string().trim().max(150).optional(),
  clientRequestId: z.uuid().optional(),
});
export type CreateStoryPayload = z.infer<typeof CreateStorySchema>;

// Validate form đăng story (đọc từ native FormData). Caption không bắt buộc.
export const StoryComposerSchema = z.object({
  caption: z.string().trim().max(150, { error: 'Caption story tối đa 150 ký tự' }),
  media: z
    .instanceof(File, { error: 'Hãy chọn một ảnh' })
    .refine((file) => file.size > 0, { error: 'Hãy chọn một ảnh' })
    .refine((file) => file.size <= MAX_MEDIA_BYTES, { error: 'Ảnh vượt quá 5MB' })
    .refine((file) => (ALLOWED_MEDIA_TYPES as readonly string[]).includes(file.type), {
      error: 'Chỉ nhận JPEG, PNG hoặc WebP',
    }),
});