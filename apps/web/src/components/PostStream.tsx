import { useRef } from 'react';
import type { FeedStatus } from '../hooks/useSocialFeed';
import type { FeedPost } from '../lib/feed';
import { EvidencePostCard } from './EvidencePostCard';

interface PostStreamProps {
  posts: FeedPost[];
  status: FeedStatus;
  onDiscard: (clientRequestId: string) => void;
}

export function PostStream({ posts, status, onDiscard }: PostStreamProps) {
  const queuedCount = posts.filter((post) => post.queued).length;
  const titleRef = useRef<HTMLHeadingElement>(null);

  const discard = (clientRequestId: string) => {
    onDiscard(clientRequestId);
    // Nút Huỷ biến mất cùng card: đưa focus về tiêu đề feed thay vì rơi ra <body> (WCAG 2.4.3).
    titleRef.current?.focus();
  };

  return (
    <section className="post-stream" aria-labelledby="post-stream-title">
      <h2 id="post-stream-title" ref={titleRef} tabIndex={-1}>
        Bảng tin
      </h2>

      {/* Trạng thái đặt trong vùng aria-live, không console.log trong JSX. */}
      <p className="post-stream__status" aria-live="polite">
        {status === 'loading' && 'Đang tải bảng tin…'}
        {status === 'error' && 'Chưa kết nối được API — bài mới vẫn hiển thị real-time qua Pusher.'}
        {status === 'ready' && posts.length === 0 && 'Chưa có bài nào.'}
        {queuedCount > 0 && ` ${queuedCount} bài sẽ tự gửi khi có mạng.`}
      </p>

      <ul className="post-stream__list">
        {posts.map((post) => (
          // key ổn định, duy nhất: _id từ MongoDB, hoặc "optimistic-<clientRequestId>" cho card tạm.
          <li key={post._id} className={post.pending ? 'post-stream__item--pending' : undefined}>
            {post.pending && !post.queued && <p className="post-stream__pending">Đang đăng…</p>}
            {post.queued && (
              <div className="post-stream__queued">
                <p className="sync-badge">
                  <span aria-hidden="true">⏳ </span>Đang chờ đồng bộ
                </p>
                <button
                  type="button"
                  aria-label={`Huỷ bài đang chờ: ${post.caption}`}
                  onClick={() => post.clientRequestId && discard(post.clientRequestId)}
                >
                  Huỷ
                </button>
              </div>
            )}
            <EvidencePostCard post={post} />
          </li>
        ))}
      </ul>
    </section>
  );
}