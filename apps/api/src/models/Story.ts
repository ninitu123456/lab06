import { Schema, model, type InferSchemaType } from 'mongoose';

/** Story sống 24 giờ kể từ lúc đăng. */
export const STORY_TTL_MS = 24 * 60 * 60 * 1000;

const storySchema = new Schema(
  {
    authorUid: { type: String, required: true },
    username: { type: String, required: true, trim: true },
    mediaUrl: { type: String, required: true },
    caption: { type: String, trim: true, maxlength: 150 },
    clientRequestId: { type: String },
    // Mốc hết hạn tuyệt đối; TTL index bên dưới tự xoá document khi tới mốc này.
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, versionKey: false },
);

// TTL index: expireAfterSeconds 0 = xoá đúng lúc expiresAt (TTL monitor của MongoDB chạy ~60 giây/lần,
// nên query vẫn lọc expiresAt > now để story hết hạn không hiện thêm tối đa 1 phút).
storySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
storySchema.index({ createdAt: -1 });
storySchema.index(
  { authorUid: 1, clientRequestId: 1 },
  { unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } } },
);

export type StoryDoc = InferSchemaType<typeof storySchema>;
export const Story = model('Story', storySchema);