import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectMcpServers, type ConnectedMcp } from '../src/mcpClients.js';
import { createQaAgent } from '../src/qaAgent.js';
import { scriptedModel } from './helpers.js';

// Trang cố tình có lỗi: <div onclick> giả làm nút.
const PAGE = `<!doctype html><html lang="vi"><body><main><h1>Feed</h1>
<button type="button" aria-pressed="false">Thích</button>
<div class="post__option" onclick="void 0">Share</div></main></body></html>`;

let mcp: ConnectedMcp;
let site: Server;
let url: string;

beforeAll(async () => {
  site = createServer((_req, res) => res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(PAGE));
  await new Promise<void>((resolve) => site.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(site.address() as AddressInfo).port}/`;
  mcp = await connectMcpServers({ devtools: false });
}, 60_000);

afterAll(async () => {
  await mcp?.close();
  site?.close();
});

describe('MCP integration (audit server + Playwright MCP)', () => {
  it('exposes our audit tools and ONLY read-only Playwright tools', () => {
    const names = Object.keys(mcp.tools);
    expect(names).toEqual(expect.arrayContaining(['check_env_leaks', 'audit_wcag_buttons', 'browser_navigate', 'browser_snapshot']));
    // Least privilege: không có click/type/eval/run_code trong tay agent.
    for (const forbidden of ['browser_click', 'browser_type', 'browser_evaluate', 'browser_run_code_unsafe', 'browser_file_upload']) {
      expect(names).not.toContain(forbidden);
    }
  });

  it('reads the live accessibility tree through browser_snapshot', async () => {
    const agent = createQaAgent({
      model: scriptedModel([
        { toolName: 'browser_navigate', input: { url } },
        { toolName: 'browser_snapshot', input: {} },
        { text: 'done' },
      ]),
      mcpTools: mcp.tools,
      patchRoot: '.',
    });
    const result = await agent.generate({ prompt: 'snapshot' });
    const output = result.steps[1]?.toolResults[0]?.output as { content?: { text?: string }[] } | undefined;
    const snapshot = output?.content?.map((c) => c.text ?? '').join('\n') ?? '';
    expect(snapshot).toContain('- main');
    expect(snapshot).toContain('button "Thích"');
    // <div onclick> KHÔNG xuất hiện như một button trong cây a11y -> bằng chứng vi phạm WCAG 4.1.2.
    expect(snapshot).not.toContain('button "Share"');
    expect(snapshot).toMatch(/generic \[ref=\w+\]: Share/);
  }, 90_000);
});