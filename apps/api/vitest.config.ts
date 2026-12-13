import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // Giá trị GIẢ chỉ dùng cho test — không phải secret thật.
    env: {
      MONGODB_URI: 'mongodb://127.0.0.1:27017/lab06-test',
      FIREBASE_PROJECT_ID: 'test-project',
      GOOGLE_APPLICATION_CREDENTIALS: 'unused-in-tests.json',
      CLOUDINARY_CLOUD_NAME: 'test-cloud',
      CLOUDINARY_API_KEY: '111111111111111',
      CLOUDINARY_API_SECRET: 'test-secret-not-real',
      PUSHER_APP_ID: '1',
      PUSHER_KEY: 'test-key',
      PUSHER_SECRET: 'test-secret',
      PUSHER_CLUSTER: 'ap1',
    },
  },
});