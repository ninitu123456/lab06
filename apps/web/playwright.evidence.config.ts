import { defineConfig, devices } from '@playwright/test';

// Cấu hình RIÊNG để tái tạo ảnh bằng chứng (`npm run evidence`), tách khỏi bộ E2E:
// testDir ./evidence + testMatch *.evidence.ts -> `npm run test:e2e` (./e2e, *.e2e.ts) và Vitest (*.test.ts) không chạy nhầm.
// Giá trị env GIẢ, giống playwright.config.ts — không phải secret.
const EVIDENCE_ENV = {
  VITE_FIREBASE_API_KEY: 'e2e-placeholder',
  VITE_FIREBASE_AUTH_DOMAIN: 'e2e-placeholder.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 'e2e-placeholder',
  VITE_FIREBASE_APP_ID: '1:000000000000:web:e2e',
  VITE_PUSHER_KEY: 'e2e-placeholder',
  VITE_PUSHER_CLUSTER: 'ap1',
};

const PORT = 4174; // khác cổng E2E (4173) để script có thể chạy `npm run test:e2e` lồng bên trong

export default defineConfig({
  testDir: './evidence',
  testMatch: '**/*.evidence.ts',
  workers: 1, // ảnh tổng hợp cuối dùng lại kết quả của các bước trước -> chạy tuần tự
  timeout: 300_000,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 1280, height: 800 },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } }],
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${PORT} --strictPort --bypass-lock`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: true,
    env: EVIDENCE_ENV,
    timeout: 60_000,
  },
});
