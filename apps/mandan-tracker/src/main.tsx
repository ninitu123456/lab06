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

createRoot(container).render(
  <StrictMode>
    <Sentry.ErrorBoundary fallback={<ErrorFallback />}>
      <App />
    </Sentry.ErrorBoundary>
  </StrictMode>,
);