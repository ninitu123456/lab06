import { defineConfig, devices } from '@playwright/test';

// Giá trị GIẢ, chỉ đủ để env.ts (Zod) cho app khởi động trong test — không phải secret.
const E2E_ENV = {
  VITE_FIREBASE_API_KEY: 'e2e-placeholder',
  VITE_FIREBASE_AUTH_DOMAIN: 'e2e-placeholder.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 'e2e-placeholder',
  VITE_FIREBASE_APP_ID: '1:000000000000:web:e2e',
  VITE_PUSHER_KEY: 'e2e-placeholder',
  VITE_PUSHER_CLUSTER: 'ap1',
};

const PORT = 4173;

const browser = {
  ...devices['Desktop Chrome'],
  // E2E_CHANNEL=chrome: dùng Chrome đã cài sẵn thay vì tải Chromium của Playwright.
  ...(process.env.E2E_CHANNEL ? { channel: process.env.E2E_CHANNEL } : {}),
  // Chỉ dùng khi chạy Chrome bằng root trong container (giống MCP_BROWSER_NO_SANDBOX ở qa-agent).
  ...(process.env.E2E_NO_SANDBOX === 'true' ? { launchOptions: { args: ['--no-sandbox'] } } : {}),
};

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts', // KHÔNG dùng *.spec.ts / *.test.ts để Vitest không chạy nhầm
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', testIgnore: '**/inp.e2e.ts', use: browser },
    // Đo thời gian thật: chạy sau cùng và từng test một. Chạy chung với các test khác thì số đo là của máy đang bận.
    { name: 'inp', testMatch: '**/inp.e2e.ts', dependencies: ['chromium'], fullyParallel: false, use: browser },
  ],
  webServer: {
    // --bypass-lock: Vite chỉ cho 1 dev server/project; máy dev thường đang mở sẵn `npm run dev` (5173).
    // Server E2E dùng cổng riêng (4173) + env giả nên chạy song song an toàn.
    command: `npm run dev -- --host 127.0.0.1 --port ${PORT} --strictPort --bypass-lock`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    env: E2E_ENV,
    timeout: 60_000,
  },
});