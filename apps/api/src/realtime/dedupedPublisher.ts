import type { PostRecord } from '../repositories/postRepository.js';

const MAX_REMEMBERED = 5_000;

/** Cùng tác giả và clientRequestId là cùng một lần đăng; bài không có id thì dùng _id của MongoDB. */
const keyOf = (post: PostRecord) =>
  post.clientRequestId ? `${post.authorUid}:${post.clientRequestId}` : post._id;

/**
 * Route và change stream cùng báo một bài mới: chỉ phát Pusher MỘT lần, ai tới trước thì phát.
 * Lần phát đầu thất bại thì người tới sau phát lại, nên bài không bị mất sự kiện vì Pusher chập chờn.
 */
export function createDedupedPublisher(publish: (post: PostRecord) => Promise<void>) {
  const published = new Map<string, Promise<void>>();

  return async (post: PostRecord): Promise<void> => {
    const key = keyOf(post);
    const earlier = published.get(key);
    if (earlier) {
      const delivered = await earlier.then(
        () => true,
        () => false,
      );
      if (delivered) return;
    }
    const attempt = publish(post);
    published.set(key, attempt);
    if (published.size > MAX_REMEMBERED) published.delete(published.keys().next().value!);
    await attempt;
  };
}
