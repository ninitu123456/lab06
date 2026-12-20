import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/env.js';

// Giá trị GIẢ chỉ dùng cho test — không phải secret thật.
const valid: Record<string, string> = {
  MONGODB_URI: 'mongodb://127.0.0.1:27017/s3t_pulse_test',
  FIREBASE_PROJECT_ID: 'test-project',
  CLOUDINARY_CLOUD_NAME: 'test-cloud',
  CLOUDINARY_API_KEY: '111111111111111',
  CLOUDINARY_API_SECRET: 'test-secret-not-real',
  PUSHER_APP_ID: '1',
  PUSHER_KEY: 'test-key',
  PUSHER_SECRET: 'test-secret',
  PUSHER_CLUSTER: 'ap1',
};

/** Bản sao bỏ bớt key (không destructure biến thừa -> không vướng no-unused-vars). */
function without(source: Record<string, string>, ...keys: string[]): Record<string, string> {
  const copy = { ...source };
  for (const key of keys) delete copy[key];
  return copy;
}

describe('loadEnv', () => {
  it('applies safe defaults (localhost bind, port 5100, local web origin, capstone folder)', () => {
    expect(loadEnv(valid)).toMatchObject({
      HOST: '127.0.0.1',
      PORT: 5100,
      NODE_ENV: 'development',
      WEB_ORIGIN: ['http://localhost:5175'],
      CLOUDINARY_FOLDER: 's3t-pulse',
    });
  });

  it('does not require a service-account file (verifyIdToken only needs the project id)', () => {
    expect(loadEnv(valid).GOOGLE_APPLICATION_CREDENTIALS).toBeUndefined();
  });

  it('reads PORT from the platform (Railway) and binds 0.0.0.0 in production', () => {
    expect(loadEnv({ ...valid, NODE_ENV: 'production', HOST: '0.0.0.0', PORT: '8080' })).toMatchObject({
      NODE_ENV: 'production',
      HOST: '0.0.0.0',
      PORT: 8080,
    });
  });

  it('splits several web origins', () => {
    const env = loadEnv({ ...valid, WEB_ORIGIN: 'http://localhost:5175, https://pulse.example.com' });
    expect(env.WEB_ORIGIN).toEqual(['http://localhost:5175', 'https://pulse.example.com']);
  });

  it('names missing variables without printing any value', () => {
    const rest = without(valid, 'CLOUDINARY_API_SECRET', 'PUSHER_KEY');
    expect(() => loadEnv({ ...rest, MONGODB_URI: 'postgres://wrong' })).toThrow(
      /MONGODB_URI.*CLOUDINARY_API_SECRET.*PUSHER_KEY/,
    );
    expect(() => loadEnv(rest)).not.toThrow(/test-secret-not-real/);
  });

  it('rejects origins with paths or wildcards', () => {
    expect(() => loadEnv({ ...valid, WEB_ORIGIN: 'https://pulse.example.com/' })).toThrow('WEB_ORIGIN');
    expect(() => loadEnv({ ...valid, WEB_ORIGIN: '*' })).toThrow('WEB_ORIGIN');
  });
});