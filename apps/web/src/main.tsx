import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// React 19: ReactDOM.render đã bị xoá -> bắt buộc dùng createRoot.
// Không dùng non-null assertion (!): kiểm tra container tường minh.
const container = document.getElementById('root');
if (!container) throw new Error('Root container #root missing in index.html');

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);