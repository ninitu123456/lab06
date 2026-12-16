import { defineConfig } from 'vitest/config';
import unit from './vitest.config.js';

// Test chạm database thật (PostgreSQL, Redis, MongoDB). Tách khỏi `npm test` để unit test vẫn chạy không cần gì.
// Cần `npm run db:up` trước. Giá trị mặc định khớp docker-compose.yml.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/integration/**/*.itest.ts'],
    globalSetup: ['test/integration/globalSetup.ts'],
    testTimeout: 15_000, // dài hơn vi.waitFor (5 giây) để báo đúng assertion bị sai
    fileParallelism: false, // các file dùng chung một database test
    env: {
      ...unit.test?.env,
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgresql://lab06:lab06_dev_only@127.0.0.1:5432/lab06_test',
      REDIS_URL: process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:6379/15', // db 15: không đụng bộ đếm của server dev
      MONGODB_URI: process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017/lab06_integration_test',
    },
  },
});
