import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import * as Sentry from '@sentry/react';
import App from './App.tsx';
import { ErrorFallback } from './components/ErrorFallback.tsx';
import { initSentry } from './lib/sentry.ts';
import './index.css';

// Bật Sentry TRƯỚC khi render để đo được cả lần tải trang đầu tiên (không có DSN -> tự tắt).
initSentry();

// React 19: bắt buộc createRoot; kiểm tra container tường minh thay vì non-null assertion.
const container = document.getElementById('root');
if (!container) throw new Error('Root container #root missing in index.html');

// React 19 không ném lại lỗi ra window nữa -> phải đưa handler của Sentry vào createRoot:
// - onUncaughtError: lỗi KHÔNG có ErrorBoundary nào bắt
// - onRecoverableError: lỗi React tự phục hồi (hydration...)
// Lỗi do ErrorBoundary bắt đã được Sentry.ErrorBoundary gửi -> không gắn onCaughtError để tránh gửi 2 lần.
createRoot(container, {
  onUncaughtError: Sentry.reactErrorHandler(),
  onRecoverableError: Sentry.reactErrorHandler(),
}).render(
  <StrictMode>
    <Sentry.ErrorBoundary fallback={<ErrorFallback />}>
      <App />
    </Sentry.ErrorBoundary>
  </StrictMode>,
);