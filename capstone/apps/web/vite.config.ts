import { sentryVitePlugin } from '@sentry/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Release = commit SHA (GitHub Actions / Vercel) -> Sentry biết lỗi thuộc bản deploy nào.
const release = process.env.VITE_SENTRY_RELEASE ?? process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA;
if (release) process.env.VITE_SENTRY_RELEASE = release;

// Chỉ upload source map khi có token (bước deploy trong CI). Máy dev / E2E: không sinh source map.
const uploadSourceMaps = Boolean(process.env.SENTRY_AUTH_TOKEN);

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    ...(uploadSourceMaps
      ? [
          sentryVitePlugin({
            org: process.env.SENTRY_ORG,
            project: process.env.SENTRY_PROJECT,
            authToken: process.env.SENTRY_AUTH_TOKEN,
            release: release ? { name: release } : undefined,
            // Upload xong thì xoá .map khỏi dist -> mã nguồn không lộ trên URL public.
            sourcemaps: { filesToDeleteAfterUpload: ['./dist/**/*.map'] },
            telemetry: false,
          }),
        ]
      : []),
  ],
  server: {
    // API của capstone chạy ở 127.0.0.1:5100 (preview dùng lại cấu hình này).
    proxy: { '/api': 'http://127.0.0.1:5100' },
  },
  build: {
    target: 'es2022',
    // 'hidden': có .map để upload nhưng bundle KHÔNG trỏ tới nó.
    sourcemap: uploadSourceMaps ? 'hidden' : false,
  },
});