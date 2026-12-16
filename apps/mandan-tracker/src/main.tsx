import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// React 19: bắt buộc createRoot; kiểm tra container tường minh thay vì non-null assertion.
const container = document.getElementById('root');
if (!container) throw new Error('Root container #root missing in index.html');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);