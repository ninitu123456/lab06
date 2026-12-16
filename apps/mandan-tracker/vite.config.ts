import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { sentryVitePlugin } from '@sentry/vite-plugin';

// Release = commit SHA (Vercel hoặc GitHub Actions) -> Sentry biết lỗi thuộc bản deploy nào.
const release = process.env.VITE_SENTRY_RELEASE ?? process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA;
if (release) process.env.VITE_SENTRY_RELEASE = release;

// Chỉ upload source map khi có token (trong CI). Máy dev: không token -> không sinh source map.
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
            // Upload xong thì xoá .map khỏi dist -> source không lộ trên URL public.
            sourcemaps: { filesToDeleteAfterUpload: ['./dist/**/*.map'] },
            telemetry: false,
          }),
        ]
      : []),
  ],
  build: {
    target: 'es2022',
    // 'hidden': có file .map để upload nhưng bundle KHÔNG trỏ tới nó.
    sourcemap: uploadSourceMaps ? 'hidden' : false,
  },
});