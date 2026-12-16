import { startTransition } from 'react';

export interface TextBatcher {
  /** Nhận thêm một đoạn chữ. Gọi bao nhiêu lần cũng được, không chờ. */
  push: (piece: string) => void;
  /** Hết chữ: vẽ ngay phần còn lại. */
  finish: () => void;
  /** Bỏ mọi thứ đang chờ vẽ. */
  cancel: () => void;
}

export type CreateTextBatcher = (render: (text: string) => void) => TextBatcher;

/**
 * Gom các đoạn chữ của AI: nhiều nhất một lần cập nhật React cho mỗi khung hình, dù model gửi bao nhiêu token.
 * - requestAnimationFrame: màn hình chỉ vẽ một lần mỗi khung hình, cập nhật nhiều hơn là làm thừa trên luồng chính.
 * - startTransition: người dùng đang gõ hoặc bấm thì React xử lý việc đó trước, chữ của AI chờ.
 */
export const createFrameBatcher: CreateTextBatcher = (render) => {
  let text = '';
  let frame: number | null = null;

  const clearFrame = () => {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
  };

  return {
    push(piece) {
      text += piece;
      frame ??= requestAnimationFrame(() => {
        frame = null;
        startTransition(() => render(text));
      });
    },
    // Tab đang ẩn thì trình duyệt không chạy requestAnimationFrame, nên lần vẽ cuối không được dựa vào nó.
    finish() {
      clearFrame();
      render(text);
    },
    cancel: clearFrame,
  };
};
