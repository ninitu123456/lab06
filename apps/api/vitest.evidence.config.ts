import { defineConfig } from 'vitest/config';
import integration from './vitest.integration.config.js';

// Tạo lại log bằng chứng: `npm run evidence -- a2` hoặc `-- a4`. Dùng chung database test và cách dựng của integration test.
export default defineConfig({ test: { ...integration.test, include: ['evidence/**/*.evidence.ts'] } });
