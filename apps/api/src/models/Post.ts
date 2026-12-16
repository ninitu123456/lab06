import { Schema, model, type InferSchemaType } from 'mongoose';

const postSchema = new Schema(
  {
    authorUid: { type: String, required: true },
    username: { type: String, required: true, trim: true },
    caption: { type: String, required: true, trim: true, maxlength: 500 },
    mediaUrl: { type: String, required: true },
    // Do client sinh (crypto.randomUUID) cho mỗi lần bấm "Đăng": dùng để chống double-submit
    // và để client ghép card optimistic với bài thật (HW1).
    clientRequestId: { type: String },
    // Bonus A2: correlationId nối với moderation_audit_log trong PostgreSQL, để đối soát khi request bị ngắt.
    verification: {
      type: new Schema(
        { correlationId: { type: String, required: true }, verifiedAt: { type: Date, required: true } },
        { _id: false },
      ),
    },
  },
  { timestamps: true, versionKey: false },
);

// Contract HW1 (Slide 19/30): index { createdAt: 1 }. Index 1 trường dùng được cho sort cả 2 chiều.
postSchema.index({ createdAt: 1 });
postSchema.index({ authorUid: 1, createdAt: -1 });
// Idempotency: mỗi user chỉ tạo được 1 bài cho 1 clientRequestId.
postSchema.index(
  { authorUid: 1, clientRequestId: 1 },
  { unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } } },
);

export type PostDoc = InferSchemaType<typeof postSchema>;
export const Post = model('Post', postSchema);