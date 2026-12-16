import { randomUUID } from 'node:crypto';
import { Post } from '../models/Post.js';

/** Dạng bài viết trả về cho client (khớp PostSchema của apps/web). */
export interface PostRecord {
  _id: string;
  authorUid: string;
  username: string;
  caption: string;
  mediaUrl: string;
  clientRequestId?: string;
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
}

interface PostLean extends NewPost {
  _id: unknown;
  createdAt: Date;
  updatedAt: Date;
}

const toRecord = (doc: PostLean): PostRecord => ({
  _id: String(doc._id),
  authorUid: doc.authorUid,
  username: doc.username,
  caption: doc.caption,
  mediaUrl: doc.mediaUrl,
  ...(doc.clientRequestId ? { clientRequestId: doc.clientRequestId } : {}),
  createdAt: doc.createdAt.toISOString(),
  updatedAt: doc.updatedAt.toISOString(),
});

export const mongoPostRepository: PostRepository = {
  async listLatest(limit) {
    const docs = await Post.find().sort({ createdAt: -1 }).limit(limit).lean<PostLean[]>();
    return docs.map(toRecord);
  },
  async findByClientRequestId(authorUid, clientRequestId) {
    const doc = await Post.findOne({ authorUid, clientRequestId }).lean<PostLean>();
    return doc ? toRecord(doc) : null;
  },
  async create(data) {
    try {
      const created = await Post.create(data);
      return toRecord(created.toObject() as PostLean);
    } catch (error) {
      // E11000: unique index { authorUid, clientRequestId } -> 2 request cùng lúc với cùng id.
      if ((error as { code?: number }).code === 11000) throw new DuplicateClientRequestError();
      throw error;
    }
  },
};

/** Repo in-memory cho test (giữ đúng ràng buộc unique như MongoDB). */
export function createInMemoryPostRepository(): PostRepository {
  const posts: PostRecord[] = [];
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
  };
}