import type { QueuedPost } from './outboxEngine';
import type { Post } from '../types/post';

/** Bất kỳ document nào có _id (Post, Story...). */
interface WithId {
  _id: string;
}

/**
 * Gộp 1 document mới vào đầu danh sách, bỏ qua nếu _id đã tồn tại.
 * Hàm thuần (pure) -> test được bằng Vitest, và dùng trong setState(prev => ...)
 * nên luôn đọc state mới nhất (không stale closure, không race).
 */
export function mergeById<T extends WithId>(prev: T[], incoming: T): T[] {
  return prev.some((item) => item._id === incoming._id) ? prev : [incoming, ...prev];
}

/** Gộp danh sách tải lần đầu với các document real-time đã tới trước đó. */
export function mergeManyById<T extends WithId>(prev: T[], incoming: T[]): T[] {
  const seen = new Set(prev.map((item) => item._id));
  const fresh = incoming.filter((item) => !seen.has(item._id));
  return [...prev, ...fresh];
}

/** Gộp 1 post mới vào đầu feed, bỏ qua nếu _id đã tồn tại. */
export function mergePost(prev: Post[], incoming: Post): Post[] {
  return mergeById(prev, incoming);
}

/** Gộp danh sách tải lần đầu với các post real-time đã tới trước đó. */
export function mergePosts(prev: Post[], incoming: Post[]): Post[] {
  return mergeManyById(prev, incoming);
}

/**
 * Chỉ giữ story còn hạn tại `now`. Trả lại đúng mảng cũ nếu không có gì hết hạn
 * để React bỏ qua re-render.
 */
export function activeStories<T extends { expiresAt: string }>(stories: T[], now: Date): T[] {
  const cutoff = now.getTime();
  const active = stories.filter((story) => new Date(story.expiresAt).getTime() > cutoff);
  return active.length === stories.length ? stories : active;
}

/**
 * Bài trên feed: bài thật, hoặc card tạm chưa lưu xong (`pending`).
 * `queued`: chưa gửi được vì mất mạng, đang nằm trong hàng đợi.
 */
export type FeedPost = Post & { pending?: boolean; queued?: boolean };

/** _id của card tạm; giống nhau giữa useOptimistic và hàng đợi nên React giữ nguyên DOM của card. */
export const temporaryPostId = (clientRequestId: string) => `optimistic-${clientRequestId}`;

/**
 * Đặt các bài trong hàng đợi lên đầu feed. Bỏ bài `failed` (đã có banner riêng, không để card kẹt)
 * và bài mà bản thật đã có trong feed.
 */
export function withQueuedPosts(posts: Post[], queued: QueuedPost[]): FeedPost[] {
  const cards = queued
    .filter((entry) => entry.status !== 'failed')
    .filter((entry) => !posts.some((post) => isSameSubmission(post, entry)))
    .map(
      (entry): FeedPost => ({
        _id: temporaryPostId(entry.clientRequestId),
        authorUid: entry.authorUid,
        username: entry.username,
        caption: entry.caption,
        mediaUrl: entry.previewUrl ?? '',
        clientRequestId: entry.clientRequestId,
        createdAt: entry.createdAt,
        pending: true,
        queued: entry.status === 'pending',
      }),
    );
  return cards.length === 0 ? posts : [...cards.reverse(), ...posts];
}

/** clientRequestId chỉ duy nhất trong phạm vi một tác giả (giống unique index phía server). */
export function isSameSubmission(
  a: { authorUid: string; clientRequestId?: string },
  b: { authorUid: string; clientRequestId?: string },
): boolean {
  return a.clientRequestId !== undefined && a.clientRequestId === b.clientRequestId && a.authorUid === b.authorUid;
}

/**
 * Reducer cho React 19 useOptimistic.
 * Card tạm mang clientRequestId; nếu bài thật cùng clientRequestId đã có trong state gốc
 * (tới qua HTTP response hoặc Pusher echo) thì KHÔNG thêm card tạm -> không bao giờ nhân đôi.
 * React chạy lại reducer mỗi khi state gốc đổi trong lúc transition còn chạy.
 */
export function applyOptimisticPost(current: FeedPost[], temp: FeedPost): FeedPost[] {
  if (temp.clientRequestId && current.some((post) => post.clientRequestId === temp.clientRequestId)) {
    return current;
  }
  return [temp, ...current];
}