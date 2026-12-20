import { defineConfig, devices } from '@playwright/test';

const PORT = 4175; // `npm run preview` của capstone/apps/web (strictPort)

export default defineConfig({
  testDir: './specs',
  testMatch: '**/*.e2e.ts',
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
        ...(process.env.E2E_NO_SANDBOX === 'true' ? { launchOptions: { args: ['--no-sandbox'] } } : {}),
      },
    },
  ],
  webServer: {
    // Test trên BẢN BUILD THẬT, giống bản deploy.
    cwd: '../../apps/web',
    command: 'npm run build && npm run preview -- --host 127.0.0.1',
    url: `http://127.0.0.1:${PORT}`,
    // Không dùng lại server đang chạy: server đó có thể build THIẾU cờ E2E.
    reuseExistingServer: false,
    timeout: 180_000,
    // Biến môi trường có sẵn được ưu tiên hơn .env -> tắt Firebase/Pusher/Sentry thật trong E2E.
    env: {
      VITE_E2E_FAKE_AUTH: 'true',
      VITE_FIREBASE_API_KEY: '',
      VITE_FIREBASE_AUTH_DOMAIN: '',
      VITE_FIREBASE_PROJECT_ID: '',
      VITE_FIREBASE_APP_ID: '',
      VITE_PUSHER_KEY: '',
      VITE_PUSHER_CLUSTER: '',
      VITE_SENTRY_DSN: '',
    },
  },
});