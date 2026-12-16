import { describe, expect, it } from 'vitest';
import { loadCommentConfig, loadReviewConfig, loadServerConfig } from '../src/config.js';

const base = { GITHUB_REPOSITORY: 'owner/repo' };

describe('loadServerConfig', () => {
  it('has safe local defaults', () => {
    const config = loadServerConfig({ ...base, GITHUB_TOKEN: '' });
    expect(config).toMatchObject({ MCP_PORT: 3335, MCP_ALLOWED_ORIGINS: ['http://127.0.0.1:3335'] });
    expect(config.GITHUB_TOKEN).toBeUndefined();
  });

  it('parses a comma separated origin list', () => {
    const config = loadServerConfig({ ...base, PREVIEW_ORIGINS: 'http://127.0.0.1:4173, https://preview.example' });
    expect(config.PREVIEW_ORIGINS).toEqual(['http://127.0.0.1:4173', 'https://preview.example']);
  });

  it.each(['*', 'null', 'http://127.0.0.1:4173/path', 'file:///etc', ','])('rejects %s as an origin', (value) => {
    expect(() => loadServerConfig({ ...base, MCP_ALLOWED_ORIGINS: value })).toThrow('MCP_ALLOWED_ORIGINS');
  });

  it('requires one fixed repository', () => {
    expect(() => loadServerConfig({})).toThrow('GITHUB_REPOSITORY');
    expect(() => loadServerConfig({ GITHUB_REPOSITORY: 'owner/repo/../other' })).toThrow('GITHUB_REPOSITORY');
  });

  it('never prints a rejected value', () => {
    const secret = ['ghp', 'not-a-real-token'].join('_');
    expect(() => loadServerConfig({ ...base, GITHUB_API_URL: secret })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining(secret) }),
    );
  });
});

describe('reviewer configuration', () => {
  it('treats empty optional variables as not configured', () => {
    const config = loadReviewConfig({ PR_NUMBER: '7', GEMINI_API_KEY: '', GEMINI_MODEL: '', BASE_PREVIEW_URL: '' });
    expect(config.PR_NUMBER).toBe(7);
    expect([config.GEMINI_API_KEY, config.BASE_PREVIEW_URL]).toEqual([undefined, undefined]);
    expect(config.GEMINI_MODEL).toBe('gemini-3.8-flash');
  });

  it('cannot publish a comment without a token', () => {
    expect(() => loadCommentConfig({ ...base, PR_NUMBER: '7' })).toThrow('GITHUB_TOKEN');
  });
});
