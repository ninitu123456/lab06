import { describe, expect, it } from 'vitest';
import { loadEnv } from '../src/env.js';

const valid = {
  MONGODB_URI: 'mongodb://127.0.0.1:27017/s3t_pulse_test',
  FIREBASE_PROJECT_ID: 'test-project',
  GOOGLE_APPLICATION_CREDENTIALS: 'unused-in-tests.json',
};

describe('loadEnv', () => {
  it('applies safe defaults (localhost bind, port 5100, local web origin)', () => {
    expect(loadEnv(valid)).toMatchObject({
      HOST: '127.0.0.1',
      PORT: 5100,
      NODE_ENV: 'development',
      WEB_ORIGIN: ['http://localhost:5175'],
    });
  });

  it('splits several web origins', () => {
    const env = loadEnv({ ...valid, WEB_ORIGIN: 'http://localhost:5175, https://pulse.example.com' });
    expect(env.WEB_ORIGIN).toEqual(['http://localhost:5175', 'https://pulse.example.com']);
  });

  it('names missing variables without printing any value', () => {
    expect(() => loadEnv({ MONGODB_URI: 'postgres://wrong' })).toThrow(
      /MONGODB_URI.*FIREBASE_PROJECT_ID.*GOOGLE_APPLICATION_CREDENTIALS/,
    );
  });

  it('rejects origins with paths or wildcards', () => {
    expect(() => loadEnv({ ...valid, WEB_ORIGIN: 'https://pulse.example.com/' })).toThrow('WEB_ORIGIN');
    expect(() => loadEnv({ ...valid, WEB_ORIGIN: '*' })).toThrow('WEB_ORIGIN');
  });
});