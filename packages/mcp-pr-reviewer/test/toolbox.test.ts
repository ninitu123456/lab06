import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import type { GitHubReader } from '../src/lib/github.js';
import { createMcpHttpServer } from '../src/httpServer.js';
import { connectToolbox } from '../src/reviewer/toolbox.js';
import { createReviewerServer } from '../src/server.js';
import { listen } from './helpers.js';

const ORIGIN = 'http://127.0.0.1:3335';
const github: GitHubReader = {
  getPullRequest: vi.fn(async (number) => ({
    number,
    title: 'PR',
    changed_files: 0,
    head: { sha: 'abc' },
    base: { sha: 'def', ref: 'main' },
  })),
  listChangedFiles: async () => [],
};

let mcp: Awaited<ReturnType<typeof listen>>;
beforeAll(async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  mcp = await listen(
    createMcpHttpServer({
      allowedOrigins: [ORIGIN],
      createServer: () => createReviewerServer({ github, previewOrigins: ['http://127.0.0.1:4173'] }),
    }),
  );
});
afterAll(() => mcp.close());

it('turns the MCP tools into snake_case Gemini declarations over Streamable HTTP', async () => {
  const toolbox = await connectToolbox({ url: `${mcp.url}/mcp`, origin: ORIGIN });
  expect(toolbox.declarations.map((item) => item.name)).toEqual(['get_pr_diff', 'audit_preview_a11y', 'measure_web_vitals']);
  expect(toolbox.declarations[0]).toMatchObject({
    type: 'function',
    parameters: { type: 'object', required: ['pull_number'], properties: { pull_number: { type: 'integer' } } },
  });
  expect(toolbox.declarations[0]?.parameters).not.toHaveProperty('$schema');
  await toolbox.close();
});

it('asks the server once for repeated calls and returns tool errors as data', async () => {
  const toolbox = await connectToolbox({ url: `${mcp.url}/mcp`, origin: ORIGIN });
  const [first, second] = await Promise.all([1, 2].map(() => toolbox.call('get_pr_diff', { pull_number: 7 })));
  expect(second).toEqual(first);
  expect(first?.structured).toMatchObject({ pull_number: 7 });
  expect(github.getPullRequest).toHaveBeenCalledTimes(1);

  expect((await toolbox.call('audit_preview_a11y', { url: 'http://169.254.169.254/' })).isError).toBe(true);
  expect((await toolbox.call('merge_pull_request', {})).isError).toBe(true);
  await toolbox.close();
});

it('is refused when its Origin is not on the allow list', async () => {
  await expect(connectToolbox({ url: `${mcp.url}/mcp`, origin: 'https://evil.example' })).rejects.toThrow();
});
