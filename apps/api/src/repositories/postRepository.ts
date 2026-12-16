import { randomUUID } from 'node:crypto';
import { isValidObjectId } from 'mongoose';
import { Post } from '../models/Post.js';

/** Dạng bài viết trả về cho client (khớp PostSchema của apps/web). */
export interface PostRecord {
  _id: string;
  authorUid: string;
  username: string;
  caption: string;
  mediaUrl: string;
  clientRequestId?: string;
  /** Có khi moderator đã xác minh bài. */
  verifiedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NewPost {
  authorUid: string;
  username: string;
  caption: string;
  mediaUrl: string;
  clientRequestId?: string;
}

export class DuplicateClientRequestError extends Error {
  constructor() {
    super('Duplicate clientRequestId for this author');
    this.name = 'DuplicateClientRequestError';
  }
}

/** Tách truy cập dữ liệu khỏi route -> test được bằng repo in-memory, không cần MongoDB. */
export interface PostRepository {
  listLatest(limit: number): Promise<PostRecord[]>;
  findByClientRequestId(authorUid: string, clientRequestId: string): Promise<PostRecord | null>;
  create(data: NewPost): Promise<PostRecord>;
  findById(id: string): Promise<PostRecord | null>;
  /** Đánh dấu bài CHƯA xác minh; trả về null nếu bài đã được xác minh hoặc không tồn tại. */
  markVerified(id: string, correlationId: string, at: Date): Promise<PostRecord | null>;
  /** correlationId của lần xác minh đang có trên bài (không lộ ra API). */
  findVerificationId(id: string): Promise<string | null>;
}

export interface PostLean extends NewPost {
  _id: unknown;
  verification?: { correlationId: string; verifiedAt: Date };
  createdAt: Date;
  updatedAt: Date;
}

export const toPostRecord = (doc: PostLean): PostRecord => ({
  _id: String(doc._id),
  authorUid: doc.authorUid,
  username: doc.username,
  caption: doc.caption,
  mediaUrl: doc.mediaUrl,
  ...(doc.clientRequestId ? { clientRequestId: doc.clientRequestId } : {}),
  ...(doc.verification ? { verifiedAt: doc.verification.verifiedAt.toISOString() } : {}),
  createdAt: doc.createdAt.toISOString(),
  updatedAt: doc.updatedAt.toISOString(),
});

export const mongoPostRepository: PostRepository = {
  async listLatest(limit) {
    const docs = await Post.find().sort({ createdAt: -1 }).limit(limit).lean<PostLean[]>();
    return docs.map(toPostRecord);
  },
  async findByClientRequestId(authorUid, clientRequestId) {
    const doc = await Post.findOne({ authorUid, clientRequestId }).lean<PostLean>();
    return doc ? toPostRecord(doc) : null;
  },
  async create(data) {
    try {
      const created = await Post.create(data);
      return toPostRecord(created.toObject() as PostLean);
    } catch (error) {
      // E11000: unique index { authorUid, clientRequestId } -> 2 request cùng lúc với cùng id.
      if ((error as { code?: number }).code === 11000) throw new DuplicateClientRequestError();
      throw error;
    }
  },
  async findById(id) {
    const doc = await Post.findById(id).lean<PostLean>();
    return doc ? toPostRecord(doc) : null;
  },
  async markVerified(id, correlationId, at) {
    // Điều kiện nằm ngay trong câu lệnh ghi: hai moderator bấm cùng lúc thì chỉ một người thắng.
    const doc = await Post.findOneAndUpdate(
      { _id: id, verification: { $exists: false } },
      { $set: { verification: { correlationId, verifiedAt: at } } },
      { returnDocument: 'after', maxTimeMS: 10_000 },
    ).lean<PostLean>();
    return doc ? toPostRecord(doc) : null;
  },
  async findVerificationId(id) {
    if (!isValidObjectId(id)) return null; // không thể là bài nào trong MongoDB
    const doc = await Post.findById(id).select('verification').lean<Pick<PostLean, 'verification'>>();
    return doc?.verification?.correlationId ?? null;
  },
};

/** Repo in-memory cho test (giữ đúng ràng buộc unique như MongoDB). */
export function createInMemoryPostRepository(): PostRepository {
  const posts: PostRecord[] = [];
  const verificationIds = new Map<string, string>();
  const find = (authorUid: string, clientRequestId: string) =>
    posts.find((p) => p.authorUid === authorUid && p.clientRequestId === clientRequestId) ?? null;
  return {
    async listLatest(limit) {
      return [...posts].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
    },
    async findByClientRequestId(authorUid, clientRequestId) {
      return find(authorUid, clientRequestId);
    },
    async create(data) {
      // Kiểm tra và ghi trong cùng một nhịp đồng bộ (không await ở giữa), giống unique index của MongoDB.
      if (data.clientRequestId && find(data.authorUid, data.clientRequestId)) {
        throw new DuplicateClientRequestError();
      }
      const now = new Date(Date.now() + posts.length).toISOString();
      const record: PostRecord = { _id: randomUUID().replace(/-/g, '').slice(0, 24), ...data, createdAt: now, updatedAt: now };
      posts.push(record);
      return record;
    },
    async findById(id) {
      return posts.find((post) => post._id === id) ?? null;
    },
    async markVerified(id, correlationId, at) {
      const index = posts.findIndex((post) => post._id === id && !post.verifiedAt);
      if (index === -1) return null;
      verificationIds.set(id, correlationId);
      return (posts[index] = { ...posts[index]!, verifiedAt: at.toISOString() });
    },
    async findVerificationId(id) {
      return verificationIds.get(id) ?? null;
    },
  };
}