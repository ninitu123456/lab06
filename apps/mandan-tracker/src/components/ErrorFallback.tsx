/** Giao diện thay thế khi app lỗi lúc render (lỗi đã được Sentry.ErrorBoundary gửi đi). */
export function ErrorFallback() {
  return (
    <main className="site-main">
      <div role="alert" className="error-fallback">
        <h1>Đã có lỗi xảy ra</h1>
        <p>Lỗi đã được ghi nhận tự động. Bạn thử tải lại trang nhé.</p>
        <button type="button" className="button" onClick={() => window.location.reload()}>
          Tải lại trang
        </button>
      </div>
    </main>
  );
}