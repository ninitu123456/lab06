import { z } from 'zod';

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