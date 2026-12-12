import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Mọi request /api/* trong lúc dev được chuyển sang Express 5 (apps/api, Exercise 1.2).
    // Không còn URL *.herokuapp.com hardcode trong code client.
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
});