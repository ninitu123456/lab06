import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { StoriesStatus } from '../hooks/useStories';
import type { Story } from '../types/story';

interface StoriesCarouselProps {
  stories: Story[];
  status: StoriesStatus;
}

const timeFormatter = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });

/**
 * Dải story ngang + trình xem story bằng native <dialog>.
 * WCAG: mỗi story là <button> thật (Tab/Enter/Space), trình xem có tiêu đề (aria-labelledby),
 * Esc đóng, ←/→ chuyển story, focus tự trở về nút đã mở khi đóng (hành vi của showModal).
 * Nút Trước/Sau dùng aria-disabled (KHÔNG dùng disabled): nút đang giữ focus mà bị disabled
 * thì trình duyệt đẩy focus ra <body> -> phím mũi tên không còn tới dialog (WCAG 2.4.3).
 */
export function StoriesCarousel({ stories, status }: StoriesCarouselProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const baseId = useId();
  const titleId = `${baseId}-story-title`;

  // Story đang xem; nếu story đó vừa hết hạn và bị dọn khỏi danh sách -> undefined -> dialog đóng.
  const current = openIndex === null ? undefined : stories[openIndex];
  const atStart = openIndex === 0;
  const atEnd = openIndex === stories.length - 1;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (current && !dialog.open) dialog.showModal();
    if (!current && dialog.open) dialog.close();
  }, [current]);

  const showPrevious = () => setOpenIndex((index) => (index !== null && index > 0 ? index - 1 : index));
  const showNext = () =>
    setOpenIndex((index) => (index !== null && index < stories.length - 1 ? index + 1 : index));

  const handleKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      showPrevious();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      showNext();
    }
  };

  return (
    <section className="stories" aria-labelledby={`${baseId}-heading`}>
      <h2 id={`${baseId}-heading`}>Stories 24 giờ</h2>

      <p className="stories__status" aria-live="polite">
        {status === 'loading' && 'Đang tải stories…'}
        {status === 'error' && 'Chưa tải được stories.'}
        {status === 'ready' && stories.length === 0 && 'Chưa có story nào trong 24 giờ qua.'}
      </p>

      {stories.length > 0 && (
        <ul className="stories__list">
          {stories.map((story, index) => (
            <li key={story._id}>
              <button
                type="button"
                className="stories__item"
                aria-label={`Xem story của ${story.username}`}
                onClick={() => setOpenIndex(index)}
              >
                {/* alt="" vì tên người đăng đã là nhãn của nút (tránh đọc lặp). */}
                <img className="stories__thumb" src={story.mediaUrl} alt="" loading="lazy" />
                <span className="stories__name">{story.username}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <dialog
        ref={dialogRef}
        className="story-viewer"
        aria-labelledby={titleId}
        onClose={() => setOpenIndex(null)}
        onKeyDown={handleKeyDown}
      >
        {current && openIndex !== null && (
          <div className="story-viewer__body">
            <header className="story-viewer__header">
              <h3 id={titleId}>Story của {current.username}</h3>
              <p className="story-viewer__meta">
                <span>
                  {openIndex + 1} / {stories.length}
                </span>
                {' · '}
                <span>
                  Hết hạn lúc <time dateTime={current.expiresAt}>{timeFormatter.format(new Date(current.expiresAt))}</time>
                </span>
              </p>
            </header>

            <img
              className="story-viewer__media"
              src={current.mediaUrl}
              alt={current.caption ? current.caption : `Ảnh story của ${current.username}`}
            />
            {current.caption && <p className="story-viewer__caption">{current.caption}</p>}

            <div className="story-viewer__actions">
              <button type="button" onClick={showPrevious} aria-disabled={atStart}>
                ← Story trước
              </button>
              <button type="button" onClick={showNext} aria-disabled={atEnd}>
                Story sau →
              </button>
              <button type="button" onClick={() => setOpenIndex(null)}>
                Đóng
              </button>
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}