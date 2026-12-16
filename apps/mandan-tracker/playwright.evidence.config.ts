import { defineConfig, devices } from '@playwright/test';

const PORT = 4175;

/**
 * Sinh bằng chứng cho docs/evidence/hw3-mandan-tracker (npm run evidence).
 * Build riêng vào .evidence-dist với DSN GIẢ: Sentry bật thật trong trình duyệt,
 * nhưng mọi request tới Sentry bị hw3.evidence.ts chặn lại và đọc, không gì ra ngoài.
 */
export default defineConfig({
  testDir: './evidence',
  testMatch: '**/*.evidence.ts',
  workers: 1,
  reporter: 'list',
  use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${PORT}` },
  webServer: {
    command: `npx vite build --outDir .evidence-dist && npx vite preview --outDir .evidence-dist --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    env: {
      VITE_SENTRY_DSN: 'https://public@o0.ingest.us.sentry.io/1',
      VITE_SENTRY_TRACES_SAMPLE_RATE: '1',
      VITE_SENTRY_RELEASE: 'evidence-local',
      // Không bao giờ upload source map khi sinh bằng chứng.
      SENTRY_AUTH_TOKEN: '',
    },
    timeout: 120_000,
  },
});
