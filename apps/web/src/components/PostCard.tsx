import { useState } from 'react';
import type { Post } from '../types/post';

export interface PostCardProps {
  post: Post;
}

export function PostCard({ post }: PostCardProps) {
  const [liked, setLiked] = useState(false);
  const [verified, setVerified] = useState(false);

  return (
    <article className="post-card" aria-labelledby={`post-${post._id}-author`}>
      <header className="post-card__header">
        <h3 id={`post-${post._id}-author`} className="post-card__author">
          {post.username}
        </h3>
        <time dateTime={post.createdAt}>
          {new Date(post.createdAt).toLocaleString('vi-VN')}
        </time>
      </header>

      <img className="post-card__media" src={post.mediaUrl} alt={post.caption} loading="lazy" />

      <p className="post-card__caption">{post.caption}</p>

      {/* Legacy: <div className="post__option" onClick=...> -> không focus/Enter được.
          Modern: <button> thật + aria-pressed cho trạng thái bật/tắt. */}
      <div className="post-card__actions">
        <button
          type="button"
          aria-pressed={liked}
          aria-label={liked ? `Bỏ thích bài của ${post.username}` : `Thích bài của ${post.username}`}
          onClick={() => setLiked((value) => !value)}
        >
          {liked ? '♥ Đã thích' : '♡ Thích'}
        </button>
        <button
          type="button"
          aria-pressed={verified}
          aria-label={
            verified ? `Bỏ xác minh bài của ${post.username}` : `Xác minh bài của ${post.username}`
          }
          onClick={() => setVerified((value) => !value)}
        >
          {verified ? '✔ Đã xác minh' : 'Xác minh'}
        </button>
      </div>
    </article>
  );
}