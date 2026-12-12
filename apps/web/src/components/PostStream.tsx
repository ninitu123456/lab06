import type { FeedStatus } from '../hooks/useSocialFeed';
import type { Post } from '../types/post';
import { PostCard } from './PostCard';

interface PostStreamProps {
  posts: Post[];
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
          // key ổn định, duy nhất = _id từ MongoDB (không dùng index).
          <li key={post._id}>
            <PostCard post={post} />
          </li>
        ))}
      </ul>
    </section>
  );
}