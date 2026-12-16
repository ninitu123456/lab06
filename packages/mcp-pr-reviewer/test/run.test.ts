import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Snapshot } from '../src/reviewer/measurements.js';
import { runReview } from '../src/reviewer/run.js';
import type { Toolbox } from '../src/reviewer/toolbox.js';
import { snapshot } from './helpers.js';

const HEAD = 'http://127.0.0.1:4173/';
const BASE = 'http://127.0.0.1:4174/';
const diff = {
  pull_number: 7,
  title: 'PR',
  base_ref: 'main',
  head_sha: 'abcdef1234',
  changed_files: 0,
  files: [],
  skipped: [],
};

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

function toolbox(broken: string[] = []): Toolbox {
  const pages: Record<string, Snapshot> = { [HEAD]: snapshot({ rules: { 'button-name': 1 } }), [BASE]: snapshot() };
  return {
    declarations: [],
    close: async () => {},
    async call(name, args) {
      const url = String(args.url ?? name);
      if (broken.includes(url)) return { text: `${name} failed`, isError: true };
      const page = pages[url];
      const structured = name === 'get_pr_diff' ? diff : name === 'audit_preview_a11y' ? page?.audit : page?.vitals;
      return { text: '', isError: false, structured };
    },
  };
}

describe('runReview', () => {
  it('reports measured regressions when no Gemini key is configured', async () => {
    const markdown = await runReview({ toolbox: toolbox(), pullNumber: 7, headUrl: HEAD, baseUrl: BASE });
    expect(markdown).toContain('1 regression');
    expect(markdown).toContain('được bỏ qua');
  });

  it('still publishes the measurements when Gemini fails, without its error text', async () => {
    const gemini = { apiKey: 'not-a-real-key', model: 'gemini-3.8-flash', baseUrl: 'http://127.0.0.1:1' };
    const markdown = await runReview({ toolbox: toolbox(), pullNumber: 7, headUrl: HEAD, baseUrl: BASE, gemini });
    expect(markdown).toContain('1 regression');
    expect(markdown).toContain('Gemini bị lỗi');
    expect(markdown).not.toContain('not-a-real-key');
  }, 60_000);

  it('does not call anything a regression when the base preview is broken', async () => {
    const markdown = await runReview({ toolbox: toolbox([BASE]), pullNumber: 7, headUrl: HEAD, baseUrl: BASE });
    expect(markdown).toContain('chưa so sánh được với bản gốc');
    expect(markdown).not.toContain('không thấy regression');
    expect(markdown).toContain('Có từ trước');
  });

  it.each([HEAD, 'get_pr_diff'])('fails instead of publishing a clean review when %s is broken', async (broken) => {
    await expect(runReview({ toolbox: toolbox([broken]), pullNumber: 7, headUrl: HEAD, baseUrl: BASE })).rejects.toThrow('failed');
  });
});
