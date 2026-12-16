import { defineConfig } from 'vitest/config';

// Một số test mở Chromium thật: lần đầu trên máy CI có thể mất vài giây.
export default defineConfig({ test: { testTimeout: 30_000, hookTimeout: 30_000 } });
