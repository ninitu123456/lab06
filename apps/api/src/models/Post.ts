import { Schema, model, type InferSchemaType } from 'mongoose';

const postSchema = new Schema(
  {
    authorUid: { type: String, required: true },
    username: { type: String, required: true, trim: true },
    caption: { type: String, required: true, trim: true, maxlength: 500 },
    mediaUrl: { type: String, required: true },
  },
  { timestamps: true, versionKey: false },
);

// Feed: sort({ createdAt: -1 }); trang cá nhân: lọc authorUid rồi sort createdAt.
postSchema.index({ createdAt: -1 });
postSchema.index({ authorUid: 1, createdAt: -1 });

export type PostDoc = InferSchemaType<typeof postSchema>;
export const Post = model('Post', postSchema);