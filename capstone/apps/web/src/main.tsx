import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { router } from './app/router';
import { initTheme } from './app/theme';
import { AuthProvider } from './auth/AuthProvider';
import { PulseProvider } from './state/PulseStore';
import './index.css';
import './styles/forms.css';

// Áp theme TRƯỚC khi render -> không nháy màu (không cần script inline, hợp CSP script-src 'self').
initTheme();

// React 19: createRoot + kiểm tra container tường minh (không non-null assertion).
const container = document.getElementById('root');
if (!container) throw new Error('Root container #root missing in index.html');

createRoot(container).render(
  <StrictMode>
    <AuthProvider>
      <PulseProvider>
        <RouterProvider router={router} />
      </PulseProvider>
    </AuthProvider>
  </StrictMode>,
);