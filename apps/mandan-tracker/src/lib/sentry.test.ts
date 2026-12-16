import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildSentryOptions, initSentry } from './sentry';

const DSN = 'https://publickey@o123.ingest.sentry.io/456';

afterEach(() => {
  vi.restoreAllMocks();
});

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

describe('initSentry (fail-safe)', () => {
  it('never throws on a misconfigured DSN — it logs and keeps the app alive (production blank-page regression)', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const pastedFromSnippet = `"${DSN}",`;

    expect(() => initSentry({ VITE_SENTRY_DSN: pastedFromSnippet })).not.toThrow();
    expect(initSentry({ VITE_SENTRY_DSN: pastedFromSnippet })).toBe(false);
    expect(consoleError).toHaveBeenCalledWith(
      '[sentry] disabled because of invalid configuration:',
      expect.stringContaining('VITE_SENTRY_DSN'),
    );
  });

  it('returns false without logging when there is simply no DSN', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(initSentry({})).toBe(false);
    expect(consoleError).not.toHaveBeenCalled();
  });
});