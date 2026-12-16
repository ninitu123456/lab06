import { useEffect, useRef, type RefObject } from 'react';

/**
 * Đăng nhập hoặc đăng xuất xong thì nút vừa bấm biến mất và focus rơi ra <body>: người dùng bàn phím
 * và trình đọc màn hình mất chỗ đang đứng (WCAG 2.4.3). Khi đó đưa focus về `target`.
 * `changes`: các giá trị làm giao diện đổi theo phiên đăng nhập.
 */
export function useSessionFocus(target: RefObject<HTMLElement | null>, changes: readonly unknown[]) {
  const pending = useRef(false);

  useEffect(() => {
    if (!pending.current) return;
    // Hộp thoại vừa đóng: trình duyệt còn giữ focus ở nút đã ẩn cho tới lần vẽ sau, nên phải xét cả trường hợp này.
    const active = document.activeElement;
    if (active && active !== document.body && active.checkVisibility()) return;
    pending.current = false;
    target.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- danh sách do nơi gọi quyết định, độ dài cố định
  }, changes);

  /** Bọc signIn, signUp, signOut. Đánh dấu TRƯỚC khi gọi: giao diện có thể đổi trước khi promise xong. */
  return <Args extends unknown[]>(action: (...args: Args) => Promise<void>) =>
    async (...args: Args): Promise<void> => {
      pending.current = true;
      try {
        await action(...args);
      } catch (error) {
        pending.current = false;
        throw error;
      }
    };
}
