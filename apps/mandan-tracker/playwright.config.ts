import { defineConfig, devices } from '@playwright/test';

const PORT = 4174;

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts', // không dùng *.test.ts để Vitest không chạy nhầm
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...(process.env.E2E_CHANNEL ? { channel: process.env.E2E_CHANNEL } : {}),
        // Chỉ dùng khi chạy Chrome bằng root trong container.
        ...(process.env.E2E_NO_SANDBOX === 'true' ? { launchOptions: { args: ['--no-sandbox'] } } : {}),
      },
    },
  ],
  webServer: {
    // Test trên BẢN BUILD THẬT (giống bản deploy), không phải dev server.
    command: `npm run build && npm run preview -- --host 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
    // DSN rỗng -> Sentry tắt, E2E không gửi lỗi giả lên project thật.
    env: { VITE_SENTRY_DSN: '' },
    timeout: 120_000,
  },
});