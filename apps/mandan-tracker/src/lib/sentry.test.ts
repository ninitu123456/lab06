import { describe, expect, it } from 'vitest';
import { buildSentryOptions } from './sentry';

const DSN = 'https://publickey@o123.ingest.sentry.io/456';

describe('buildSentryOptions', () => {
  it('disables Sentry when there is no DSN (dev, E2E, Lighthouse)', () => {
    expect(buildSentryOptions({})).toBeNull();
    expect(buildSentryOptions({ VITE_SENTRY_DSN: '' })).toBeNull();
  });

  it('enables RUM with tracing, release and environment when a DSN is set', () => {
    const options = buildSentryOptions({
      VITE_SENTRY_DSN: DSN,
      VITE_SENTRY_RELEASE: 'abc123',
      VITE_SENTRY_TRACES_SAMPLE_RATE: '0.1',
      MODE: 'production',
    });
    expect(options).toMatchObject({ dsn: DSN, release: 'abc123', environment: 'production', tracesSampleRate: 0.1 });
    expect(options?.integrations).toHaveLength(1);
  });

  it('explicitly disables personal data collection (SDK v11 collects it by default)', () => {
    expect(buildSentryOptions({ VITE_SENTRY_DSN: DSN })?.dataCollection).toEqual({
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      urlQueryParams: false,
      httpBodies: [],
    });
  });

  it('defaults the trace sample rate to 0.2', () => {
    expect(buildSentryOptions({ VITE_SENTRY_DSN: DSN })?.tracesSampleRate).toBe(0.2);
  });

  it('rejects an invalid DSN or sample rate instead of silently misbehaving', () => {
    expect(() => buildSentryOptions({ VITE_SENTRY_DSN: 'not a url' })).toThrow('VITE_SENTRY_DSN');
    expect(() => buildSentryOptions({ VITE_SENTRY_DSN: DSN, VITE_SENTRY_TRACES_SAMPLE_RATE: '5' })).toThrow(
      'VITE_SENTRY_TRACES_SAMPLE_RATE',
    );
  });
});