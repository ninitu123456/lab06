import { memo, useState } from 'react';
import type { FeedPost } from '../lib/feed';
import { cloudinaryImage, cloudinarySrcSet } from '../lib/cloudinaryUrl';

export interface EvidencePostCardProps {
  post: FeedPost;
}

const IMAGE_WIDTHS = [320, 640, 960] as const;
const dateFormatter = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' });

/**
 * Card bằng chứng (HW1 contract):
 * - <article> có tên (aria-labelledby -> tên người đăng), <time dateTime> máy đọc được
 * - ảnh Cloudinary f_auto/q_auto + srcset, có width/height chống layout shift, lazy load
 * - nút thật + aria-pressed; card tạm (pending) có aria-busy và khoá nút
 * - memo: bài mới chèn vào feed không làm render lại các card cũ
 */
export const EvidencePostCard = memo(function EvidencePostCard({ post }: EvidencePostCardProps) {
  const [liked, setLiked] = useState(false);
  const [verified, setVerified] = useState(false);

  const titleId = `post-${post._id}-author`;
  const pending = post.pending === true;
  const alt = post.caption ? `Ảnh bằng chứng: ${post.caption}` : `Ảnh bằng chứng của ${post.username}`;

  return (
    <article className="post-card" aria-labelledby={titleId} aria-busy={(pending && !post.queued) || undefined}>
      <header className="post-card__header">
        <h3 id={titleId} className="post-card__author">
          {post.username}
        </h3>
        <time dateTime={post.createdAt}>{dateFormatter.format(new Date(post.createdAt))}</time>
      </header>

      <img
        className="post-card__media"
        src={cloudinaryImage(post.mediaUrl, 640) || undefined}
        srcSet={cloudinarySrcSet(post.mediaUrl, IMAGE_WIDTHS)}
        sizes="(max-width: 640px) 100vw, 640px"
        width={640}
        height={420}
        alt={alt}
        loading="lazy"
        decoding="async"
      />

      <p className="post-card__caption">{post.caption}</p>

      <div className="post-card__actions">
        <button
          type="button"
          aria-pressed={liked}
          aria-label={liked ? `Bỏ thích bài của ${post.username}` : `Thích bài của ${post.username}`}
          disabled={pending}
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
          disabled={pending}
          onClick={() => setVerified((value) => !value)}
        >
          {verified ? '✔ Đã xác minh' : 'Xác minh'}
        </button>
      </div>
    </article>
  );
});