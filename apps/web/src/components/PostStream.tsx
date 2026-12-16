import type { FeedStatus } from '../hooks/useSocialFeed';
import type { FeedPost } from '../lib/feed';
import { PostCard } from './PostCard';

interface PostStreamProps {
  posts: FeedPost[];
  status: FeedStatus;
}

export function PostStream({ posts, status }: PostStreamProps) {
  return (
    <section className="post-stream" aria-labelledby="post-stream-title">
      <h2 id="post-stream-title">Bảng tin</h2>

      {/* Trạng thái đặt trong vùng aria-live, không console.log trong JSX. */}
      <p className="post-stream__status" aria-live="polite">
        {status === 'loading' && 'Đang tải bảng tin…'}
        {status === 'error' && 'Chưa kết nối được API — bài mới vẫn hiển thị real-time qua Pusher.'}
        {status === 'ready' && posts.length === 0 && 'Chưa có bài nào.'}
      </p>

      <ul className="post-stream__list">
        {posts.map((post) => (
          // key ổn định, duy nhất: _id từ MongoDB, hoặc "optimistic-<clientRequestId>" cho card tạm.
          <li key={post._id} className={post.pending ? 'post-stream__item--pending' : undefined} aria-busy={post.pending || undefined}>
            {post.pending && <p className="post-stream__pending">Đang đăng…</p>}
            <PostCard post={post} />
          </li>
        ))}
      </ul>
    </section>
  );
}