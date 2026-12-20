import { defineConfig, devices } from '@playwright/test';

/**
 * Sinh ảnh bằng chứng cho docs/evidence/capstone-s3t-pulse (npm run evidence).
 *
 * Cổng 4176, không phải 4175: chính script evidence còn chạy hai lệnh cũng cần 4175 với --strictPort
 * (`npm test` của e2e và `npx lhci autorun`). Nếu preview evidence giữ 4175 thì hai lệnh đó không bật được server.
 * Build vào thư mục riêng (.evidence-build/dist, bị gitignore qua mẫu `dist/`) để `npm run build`
 * và Playwright lồng bên trong không ghi đè bản đang được preview.
 * --bypass-lock: Vite 8 chặn tiến trình preview thứ hai của cùng project (khác cổng vẫn chặn); preview evidence
 * không ghi lock để preview của `npm test` và lhci bật được (AI_FAILURE_AUDIT #74).
 */
const PORT = 4176;
const OUT_DIR = '../../tests/e2e/.evidence-build/dist';

export default defineConfig({
  testDir: './evidence',
  testMatch: '**/*.evidence.ts',
  outputDir: 'test-results/evidence',
  workers: 1,
  timeout: 600_000,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://127.0.0.1:${PORT}`,
  },
  webServer: {
    cwd: '../../apps/web',
    command: `npx vite build --outDir ${OUT_DIR} --emptyOutDir && npx vite preview --outDir ${OUT_DIR} --host 127.0.0.1 --port ${PORT} --strictPort --bypass-lock`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
    // Giống playwright.config.ts: đăng nhập giả của E2E, tắt Firebase/Pusher/Sentry thật.
    env: {
      VITE_E2E_FAKE_AUTH: 'true',
      VITE_FIREBASE_API_KEY: '',
      VITE_FIREBASE_AUTH_DOMAIN: '',
      VITE_FIREBASE_PROJECT_ID: '',
      VITE_FIREBASE_APP_ID: '',
      VITE_PUSHER_KEY: '',
      VITE_PUSHER_CLUSTER: '',
      VITE_SENTRY_DSN: '',
      // Không bao giờ upload source map khi sinh bằng chứng.
      SENTRY_AUTH_TOKEN: '',
    },
  },
});
