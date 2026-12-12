import type { Post } from '../types/post';

/**
 * Gộp 1 post mới vào đầu feed, bỏ qua nếu _id đã tồn tại.
 * Hàm thuần (pure) -> test được bằng Vitest, và dùng trong setState(prev => ...)
 * nên luôn đọc state mới nhất (không stale closure, không race).
 */
export function mergePost(prev: Post[], incoming: Post): Post[] {
  return prev.some((post) => post._id === incoming._id) ? prev : [incoming, ...prev];
}

/** Gộp danh sách tải lần đầu với các post real-time đã tới trước đó. */
export function mergePosts(prev: Post[], incoming: Post[]): Post[] {
  const seen = new Set(prev.map((post) => post._id));
  const fresh = incoming.filter((post) => !seen.has(post._id));
  return [...prev, ...fresh];
}