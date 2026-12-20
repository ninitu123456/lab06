import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // API của capstone (commit 5) chạy ở 127.0.0.1:5100.
    proxy: { '/api': 'http://127.0.0.1:5100' },
  },
  build: {
    target: 'es2022',
  },
});