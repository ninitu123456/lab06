import type { QueuedPost } from '../lib/outboxEngine';

interface FailedPostsProps {
  posts: QueuedPost[];
  /** Đang gửi một bài khác: khoá Thử lại để không chạy chồng. */
  busy: boolean;
  onRetry: (post: QueuedPost) => void;
  onDiscard: (post: QueuedPost) => void;
}

/** Banner cho bài không gửi được: nói rõ bài nào, vì sao, và để người dùng chọn Thử lại hoặc Huỷ. */
export function FailedPosts({ posts, busy, onRetry, onDiscard }: FailedPostsProps) {
  if (posts.length === 0) return null;
  return (
    <ul className="failed-posts" aria-label="Bài chưa gửi được">
      {posts.map((post) => (
        <li key={post.clientRequestId} className="failed-posts__item">
          <p role="alert" className="failed-posts__message">
            Chưa gửi được “{post.caption}”. {post.lastError}
          </p>
          <div className="failed-posts__actions">
            <button
              type="button"
              aria-label={`Thử lại: ${post.caption}`}
              aria-disabled={busy}
              onClick={() => !busy && onRetry(post)}
            >
              Thử lại
            </button>
            <button type="button" aria-label={`Huỷ: ${post.caption}`} onClick={() => onDiscard(post)}>
              Huỷ
            </button>
          </div>
        </li>
      ))}
    </ul>
  );
}
