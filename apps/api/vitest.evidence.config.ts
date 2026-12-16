import { defineConfig } from 'vitest/config';
import integration from './vitest.integration.config.js';

// Tạo lại log bằng chứng của Bonus A2: `npm run evidence`. Dùng chung database test và cách dựng của integration test.
export default defineConfig({ test: { ...integration.test, include: ['evidence/**/*.evidence.ts'] } });
