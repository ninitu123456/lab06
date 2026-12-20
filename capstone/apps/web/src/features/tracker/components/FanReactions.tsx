import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Match, Mood, Reaction } from '../data/schema';
import { formatDate, MOOD_LABEL } from '../lib/format';
import { RESULT_LABEL, resultOf } from '../lib/streaks';

export interface FanStory {
  reaction: Reaction;
  match: Match;
}

interface FanReactionsProps {
  /** Trận mới nhất trước. */
  stories: FanStory[];
}

const MOOD_EMOJI: { [key in Mood]: string } = { angry: '😡', sad: '😢', hopeful: '🙏', ironic: '🙃' };

const matchLine = (match: Match) =>
  `${RESULT_LABEL[resultOf(match)]} ${match.goalsFor}–${match.goalsAgainst} trước ${match.opponent}`;

/**
 * Story phản ứng của fan sau trận, cùng mẫu với StoriesCarousel của apps/web:
 * mỗi story là <button>, trình xem là <dialog> gốc (Esc đóng, focus tự về nút đã mở), ←/→ chuyển story.
 * Nút Trước/Sau dùng aria-disabled: `disabled` làm nút đang focus mất focus, phím mũi tên ngừng hoạt động.
 */
export function FanReactions({ stories }: FanReactionsProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const current = openIndex === null ? undefined : stories[openIndex];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (current && !dialog.open) dialog.showModal();
    if (!current && dialog.open) dialog.close();
  }, [current]);

  const move = (step: 1 | -1) =>
    setOpenIndex((index) => (index === null || !stories[index + step] ? index : index + step));

  const handleKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    move(event.key === 'ArrowRight' ? 1 : -1);
  };

  return (
    <section aria-labelledby="fans-title">
      <h2 id="fans-title" className="section-title">
        Phản ứng của fan sau trận
      </h2>
      {stories.length === 0 ? (
        <p>Chưa có phản ứng nào.</p>
      ) : (
        <ul className="fan-strip">
          {stories.map(({ reaction, match }, index) => (
            <li key={reaction.id}>
              <button type="button" className="fan-story" onClick={() => setOpenIndex(index)}>
                <span className={`fan-story__face fan-story__face--${reaction.mood}`} aria-hidden="true">
                  {MOOD_EMOJI[reaction.mood]}
                </span>
                <span className="visually-hidden">Xem phản ứng của </span>
                <span className="fan-story__author">{reaction.author}</span>
                <span className="visually-hidden">, {MOOD_LABEL[reaction.mood]}, trận gặp </span>
                <span className="fan-story__match">{match.opponent}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <dialog
        ref={dialogRef}
        className="fan-viewer"
        aria-labelledby="fan-viewer-title"
        onClose={() => setOpenIndex(null)}
        onKeyDown={handleKeyDown}
      >
        {current && openIndex !== null && (
          <div className={`fan-viewer__body fan-viewer__body--${current.reaction.mood}`}>
            {/* aria-live: ←/→ đổi nội dung nhưng focus đứng yên, nên phải báo cho trình đọc màn hình. */}
            <div aria-live="polite">
              <h3 id="fan-viewer-title" className="fan-viewer__title">
                {current.reaction.author}
              </h3>
              <p className="section-hint">
                {openIndex + 1} / {stories.length} · {MOOD_LABEL[current.reaction.mood]}
              </p>
              <blockquote className="fan-viewer__quote">{current.reaction.text}</blockquote>
              <p className="section-hint">
                {matchLine(current.match)}, <time dateTime={current.match.date}>{formatDate(current.match.date)}</time>
              </p>
            </div>
            <div className="fan-viewer__actions">
              <button type="button" className="button button--plain" aria-disabled={openIndex === 0} onClick={() => move(-1)}>
                ← Trước
              </button>
              <button
                type="button"
                className="button button--plain"
                aria-disabled={openIndex === stories.length - 1}
                onClick={() => move(1)}
              >
                Sau →
              </button>
              <button type="button" className="button" onClick={() => setOpenIndex(null)}>
                Đóng
              </button>
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}
