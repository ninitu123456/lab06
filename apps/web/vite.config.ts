import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // packages/image-signature nằm ngoài apps/web: dev server phải được phép đọc, và chỉ đọc đúng thư mục đó.
    fs: { allow: ['.', '../../packages/image-signature'] },
    // Mọi request /api/* trong lúc dev được chuyển sang Express 5 (apps/api).
    // Dùng 127.0.0.1 (không dùng localhost): trên Windows "localhost" có thể phân giải
    // thành ::1 (IPv6) trong khi API chỉ bind 127.0.0.1 -> ECONNREFUSED.
    proxy: {
      '/api': 'http://127.0.0.1:5000',
    },
  },
});