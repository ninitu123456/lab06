/** Thay cả app khi lỗi render ngoài router (lỗi đã được Sentry.ErrorBoundary gửi đi). Tự có landmark <main>. */
export function ErrorFallback() {
  return (
    <main id="main" className="error-page">
      <div role="alert">
        <h1>Đã có lỗi xảy ra</h1>
        <p>Lỗi đã được ghi nhận tự động. Bạn thử tải lại trang nhé.</p>
        <button type="button" className="button" onClick={() => window.location.reload()}>
          Tải lại trang
        </button>
      </div>
    </main>
  );
}