import { randomUUID } from 'node:crypto';
import { Story } from '../models/Story.js';
import { DuplicateClientRequestError } from './postRepository.js';

/** Dạng story trả về cho client. */
export interface StoryRecord {
  _id: string;
  authorUid: string;
  username: string;
  mediaUrl: string;
  caption?: string;
  clientRequestId?: string;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface NewStory {
  authorUid: string;
  username: string;
  mediaUrl: string;
  caption?: string;
  clientRequestId?: string;
  expiresAt: Date;
}

export interface StoryRepository {
  /** Story còn hạn tại thời điểm `now`, mới nhất trước. */
  listActive(now: Date, limit: number): Promise<StoryRecord[]>;
  findByClientRequestId(authorUid: string, clientRequestId: string): Promise<StoryRecord | null>;
  create(data: NewStory): Promise<StoryRecord>;
}

interface StoryLean extends NewStory {
  _id: unknown;
  createdAt: Date;
  updatedAt: Date;
}

const toRecord = (doc: StoryLean): StoryRecord => ({
  _id: String(doc._id),
  authorUid: doc.authorUid,
  username: doc.username,
  mediaUrl: doc.mediaUrl,
  ...(doc.caption ? { caption: doc.caption } : {}),
  ...(doc.clientRequestId ? { clientRequestId: doc.clientRequestId } : {}),
  expiresAt: doc.expiresAt.toISOString(),
  createdAt: doc.createdAt.toISOString(),
  updatedAt: doc.updatedAt.toISOString(),
});

export const mongoStoryRepository: StoryRepository = {
  async listActive(now, limit) {
    const docs = await Story.find({ expiresAt: { $gt: now } })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean<StoryLean[]>();
    return docs.map(toRecord);
  },
  async findByClientRequestId(authorUid, clientRequestId) {
    const doc = await Story.findOne({ authorUid, clientRequestId }).lean<StoryLean>();
    return doc ? toRecord(doc) : null;
  },
  async create(data) {
    try {
      const created = await Story.create(data);
      return toRecord(created.toObject() as StoryLean);
    } catch (error) {
      if ((error as { code?: number }).code === 11000) throw new DuplicateClientRequestError();
      throw error;
    }
  },
};

/** Repo in-memory cho test. `clock` cho phép test giả lập thời gian trôi. */
export function createInMemoryStoryRepository(clock: () => Date = () => new Date()): StoryRepository {
  const stories: StoryRecord[] = [];
  const find = (authorUid: string, clientRequestId: string) =>
    stories.find((s) => s.authorUid === authorUid && s.clientRequestId === clientRequestId) ?? null;
  return {
    async listActive(now, limit) {
      return stories
        .filter((s) => s.expiresAt > now.toISOString())
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, limit);
    },
    async findByClientRequestId(authorUid, clientRequestId) {
      return find(authorUid, clientRequestId);
    },
    async create(data) {
      // Kiểm tra và ghi trong cùng một nhịp đồng bộ (không await ở giữa), giống unique index của MongoDB.
      if (data.clientRequestId && find(data.authorUid, data.clientRequestId)) {
        throw new DuplicateClientRequestError();
      }
      const createdAt = new Date(clock().getTime() + stories.length).toISOString();
      const { expiresAt, ...rest } = data;
      const record: StoryRecord = {
        _id: randomUUID().replace(/-/g, '').slice(0, 24),
        ...rest,
        expiresAt: expiresAt.toISOString(),
        createdAt,
        updatedAt: createdAt,
      };
      stories.push(record);
      return record;
    },
  };
}