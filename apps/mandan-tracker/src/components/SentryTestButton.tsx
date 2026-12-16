import { useState } from 'react';

/**
 * Chỉ hiện khi URL có ?sentry-test (dùng để lấy bằng chứng Sentry ở production).
 * Bấm -> lần render sau ném lỗi -> Sentry.ErrorBoundary bắt, gửi lên Sentry và hiện ErrorFallback.
 */
export function SentryTestButton() {
  const [explode, setExplode] = useState(false);
  if (explode) throw new Error('Sentry RUM test error from Man Dan FC Crisis Tracker');

  return (
    <button type="button" className="button button--danger" onClick={() => setExplode(true)}>
      Gửi lỗi thử tới Sentry
    </button>
  );
}