import type { mongo } from 'mongoose';
import { z } from 'zod';
import { publishBestEffort } from '../lib/publish.js';
import { Post } from '../models/Post.js';
import { toPostRecord, type PostRecord } from '../repositories/postRepository.js';

const RESTART_DELAY_MS = 5_000;
/** ChangeStreamHistoryLost: mốc cũ đã bị xoá khỏi oplog, không tiếp tục từ đó được nữa. */
const HISTORY_LOST = 286;

// Change stream đọc thẳng collection, không qua Mongoose: document do công cụ khác ghi có thể thiếu trường.
const PostDocumentSchema = z.object({
  _id: z.unknown().refine((id) => id !== undefined && id !== null),
  authorUid: z.string(),
  username: z.string(),
  caption: z.string(),
  mediaUrl: z.string(),
  clientRequestId: z.string().optional(),
  verification: z.object({ correlationId: z.string(), verifiedAt: z.date() }).optional(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

/** Change stream cần oplog: chỉ có ở replica set (setName) hoặc sharded cluster (msg = isdbgrid). */
export function supportsChangeStreams(hello: Record<string, unknown>): boolean {
  return typeof hello.setName === 'string' || hello.msg === 'isdbgrid';
}

export interface ChangeStreamHandlers {
  onInserted: (post: PostRecord) => Promise<void>;
  onUpdated: (post: PostRecord) => Promise<void>;
}

export interface PostChangeStream {
  /** Hoàn tất khi MongoDB đã mở stream: mọi thay đổi từ lúc này chắc chắn được báo. */
  ready: Promise<void>;
  stop: () => Promise<void>;
}

/** Nghe collection posts và chuyển document đầy đủ sang handler. Đứt thì tự mở lại từ đúng chỗ đã dừng. */
export function watchPosts({ onInserted, onUpdated }: ChangeStreamHandlers): PostChangeStream {
  let stopped = false;
  let resumeToken: mongo.ResumeToken | undefined;
  let stream: mongo.ChangeStream | undefined;
  let restart: ReturnType<typeof setTimeout> | undefined;
  let markReady = () => {};
  const ready = new Promise<void>((resolve) => {
    markReady = resolve;
  });

  const handleChange = (change: mongo.ChangeStreamDocument) => {
    if (change.operationType !== 'insert' && change.operationType !== 'update' && change.operationType !== 'replace') return;
    if (!change.fullDocument) return; // bài đã bị xoá trước khi MongoDB kịp tra fullDocument
    const parsed = PostDocumentSchema.safeParse(change.fullDocument);
    if (!parsed.success) {
      console.error('[api] change stream skipped an invalid post document:', String(change.documentKey._id));
      return;
    }
    const post = toPostRecord(parsed.data);
    if (change.operationType === 'insert') void publishBestEffort('posts/inserted (change stream)', () => onInserted(post));
    else void publishBestEffort('posts/updated (change stream)', () => onUpdated(post));
  };

  const open = () => {
    stream = Post.collection.watch([{ $match: { operationType: { $in: ['insert', 'update', 'replace'] } } }], {
      // Sự kiện update mặc định chỉ có các trường đã đổi; client cần cả bài.
      fullDocument: 'updateLookup',
      ...(resumeToken ? { resumeAfter: resumeToken } : {}),
    });
    // Kiểu của driver có sự kiện 'init' nhưng ChangeStream không chuyển tiếp nó; mốc đầu tiên mới là dấu hiệu đã mở.
    stream.on('resumeTokenChanged', (token) => {
      resumeToken = token;
      markReady();
    });
    stream.on('change', handleChange);
    stream.on('error', (error: Error & { code?: unknown }) => {
      if (stopped) return;
      // Driver đã tự nối lại với lỗi mạng thoáng qua; tới đây là lỗi nó không tự xử lý được.
      console.error('[api] change stream interrupted, reopening:', error);
      if (error.code === HISTORY_LOST) resumeToken = undefined;
      void stream?.close().catch(() => {});
      clearTimeout(restart);
      restart = setTimeout(open, RESTART_DELAY_MS);
    });
  };
  open();

  return {
    ready,
    async stop() {
      stopped = true;
      clearTimeout(restart);
      await stream?.close();
    },
  };
}
