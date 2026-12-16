import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadAgentEnv } from '../src/agent/env.js';
import { childEnv } from '../src/agent/mcpClient.js';

describe('childEnv (least privilege for the MCP child process)', () => {
  it('passes the repo root, system vars and A11Y_* options but never API keys or other secrets', () => {
    const env = childEnv('/repo', {
      PATH: '/usr/bin',
      GOOGLE_GENERATIVE_AI_API_KEY: 'should-not-leak',
      MONGODB_URI: 'should-not-leak',
      A11Y_BROWSER_NO_SANDBOX: 'true',
    });
    expect(env).toEqual({ A11Y_REPO_ROOT: '/repo', PATH: '/usr/bin', A11Y_BROWSER_NO_SANDBOX: 'true' });
  });
});

describe('loadAgentEnv', () => {
  it('fails fast with a clear message when the Gemini key is missing', () => {
    expect(() => loadAgentEnv({})).toThrow('GOOGLE_GENERATIVE_AI_API_KEY');
  });

  it('applies defaults and resolves the repo root', () => {
    const env = loadAgentEnv({ GOOGLE_GENERATIVE_AI_API_KEY: 'test-key' });
    expect(env).toMatchObject({
      GEMINI_MODEL: 'gemini-3.5-flash',
      TARGET_URL: 'http://localhost:5173/',
      SOURCE_DIR: 'apps/web/src',
      secretScanDir: 'apps/web',
      repoRootAbs: path.resolve('../..'),
    });
  });
});