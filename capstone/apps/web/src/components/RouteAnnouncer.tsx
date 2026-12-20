import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';

/**
 * SPA không tải lại trang -> trình đọc màn hình không biết đã sang trang mới.
 * Khi pathname đổi: đọc tiêu đề trang qua aria-live và đưa focus về <main>.
 * Lần render đầu bỏ qua (trình duyệt đã tự đọc tiêu đề khi tải trang).
 */
export function RouteAnnouncer() {
  const { pathname } = useLocation();
  const [message, setMessage] = useState('');
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    // Chờ 1 frame để trang mới kịp đặt document.title.
    const frame = window.requestAnimationFrame(() => {
      setMessage(`Đã chuyển tới ${document.title}`);
      document.getElementById('main')?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [pathname]);

  return (
    <p className="visually-hidden" aria-live="polite" aria-atomic="true">
      {message}
    </p>
  );
}