import * as Sentry from '@sentry/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { router } from './app/router';
import { initTheme } from './app/theme';
import { AuthProvider } from './auth/AuthProvider';
import { ErrorFallback } from './components/ErrorFallback';
import { initSentry } from './lib/sentry';
import { PulseProvider } from './state/PulseStore';
import './index.css';
import './styles/forms.css';

// Áp theme TRƯỚC khi render -> không nháy màu (không cần script inline, hợp CSP script-src 'self').
initTheme();
// Sentry trước render để đo cả lần tải đầu. Không có DSN / DSN sai -> tự tắt, KHÔNG làm trắng trang.
initSentry();

// React 19: createRoot + kiểm tra container tường minh (không non-null assertion).
const container = document.getElementById('root');
if (!container) throw new Error('Root container #root missing in index.html');

// React 19 không ném lỗi ra window nữa -> gắn handler của Sentry vào createRoot.
// Lỗi do ErrorBoundary bắt đã được gửi -> không gắn onCaughtError để tránh gửi 2 lần.
createRoot(container, {
  onUncaughtError: Sentry.reactErrorHandler(),
  onRecoverableError: Sentry.reactErrorHandler(),
}).render(
  <StrictMode>
    <Sentry.ErrorBoundary fallback={<ErrorFallback />}>
      <AuthProvider>
        <PulseProvider>
          <RouterProvider router={router} />
        </PulseProvider>
      </AuthProvider>
    </Sentry.ErrorBoundary>
  </StrictMode>,
);