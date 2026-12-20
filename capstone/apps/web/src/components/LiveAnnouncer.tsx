import { usePulseState } from '../state/pulseContext';

/**
 * Một vùng aria-live dùng chung: module nào cũng dispatch({ type: 'announce', message })
 * để báo kết quả (đã ký, đã lưu, lỗi...) cho người dùng trình đọc màn hình.
 * key = id -> cùng câu thông báo hai lần vẫn được đọc lại.
 */
export function LiveAnnouncer() {
  const { announcement } = usePulseState();
  return (
    <p className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
      {announcement ? <span key={announcement.id}>{announcement.message}</span> : null}
    </p>
  );
}