import { useId } from 'react';
import { useCaptionStream } from '../hooks/useCaptionStream';
import type { CreateTextBatcher } from '../lib/frameBatcher';

interface CaptionSuggestionProps {
  getDraft: () => string;
  getIdToken: () => Promise<string>;
  onAccept: (text: string) => void;
  disabled: boolean;
  /** Chỉ trang đo INP (e2e/inp) truyền vào, để so sánh với cách không gom. */
  createBatcher?: CreateTextBatcher;
}

/** Xin AI viết lại mô tả. Gợi ý hiện ở khung riêng; chữ của người dùng chỉ bị thay khi họ bấm dùng. */
export function CaptionSuggestion({ getDraft, getIdToken, onAccept, disabled, createBatcher }: CaptionSuggestionProps) {
  const { status, text, error, start, reset } = useCaptionStream(getIdToken, createBatcher);
  const errorId = useId();
  const writing = status === 'writing';

  return (
    <div className="suggestion">
      {/* Một nút cho cả hai việc, để focus không bị mất khi chuyển qua lại. */}
      <button
        type="button"
        aria-disabled={disabled}
        aria-describedby={error ? errorId : undefined}
        onClick={() => {
          if (writing) reset();
          else if (!disabled) void start(getDraft());
        }}
      >
        {writing ? 'Dừng viết' : 'Gợi ý mô tả bằng AI'}
      </button>

      {/* Trình đọc màn hình chỉ được báo lúc bắt đầu và lúc xong, không bị đọc lại sau mỗi token. */}
      <p role="status" className="suggestion__status">
        {writing && 'AI đang viết gợi ý…'}
        {status === 'done' && 'Đã viết xong gợi ý. Hãy đọc lại trước khi dùng.'}
      </p>

      {error && (
        <p id={errorId} role="alert" className="form-error">
          {error}
        </p>
      )}

      {text && (
        <p className="suggestion__text" aria-busy={writing}>
          {text}
        </p>
      )}

      {status === 'done' && (
        <div className="actions">
          <button type="button" onClick={reset}>
            Bỏ gợi ý
          </button>
          <button
            type="button"
            aria-disabled={disabled}
            onClick={() => {
              if (disabled) return;
              onAccept(text);
              reset();
            }}
          >
            Dùng gợi ý này
          </button>
        </div>
      )}
    </div>
  );
}
