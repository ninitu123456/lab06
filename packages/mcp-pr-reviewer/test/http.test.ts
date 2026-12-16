import { request as httpRequest } from 'node:http';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMcpHttpServer, MAX_BODY_BYTES } from '../src/httpServer.js';
import { createReviewerServer } from '../src/server.js';
import { listen, noGitHub } from './helpers.js';

const ORIGIN = 'http://127.0.0.1:3335';
const VERSION = '2026-07-28';
const created = vi.fn(() => createReviewerServer({ github: noGitHub, previewOrigins: ['http://127.0.0.1:4173'] }));

let app: Awaited<ReturnType<typeof listen>>;
beforeAll(async () => {
  app = await listen(createMcpHttpServer({ allowedOrigins: [ORIGIN], createServer: created }));
});
afterAll(() => app.close());
beforeEach(() => {
  created.mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

const META = {
  'io.modelcontextprotocol/protocolVersion': VERSION,
  'io.modelcontextprotocol/clientInfo': { name: 'raw', version: '1.0.0' },
  'io.modelcontextprotocol/clientCapabilities': {},
};
const discover = (version = VERSION) => ({
  jsonrpc: '2.0',
  id: 1,
  method: 'server/discover',
  params: { _meta: { ...META, 'io.modelcontextprotocol/protocolVersion': version } },
});

function post(headers: Record<string, string | undefined> = {}, body: unknown = discover()) {
  const all: Record<string, string | undefined> = {
    Origin: ORIGIN,
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
    'MCP-Protocol-Version': VERSION,
    'Mcp-Method': 'server/discover',
    ...headers,
  };
  return fetch(`${app.url}/mcp`, {
    method: 'POST',
    headers: Object.fromEntries(Object.entries(all).filter((entry): entry is [string, string] => entry[1] !== undefined)),
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('POST /mcp', () => {
  it('serves a well-formed stateless request without a session', async () => {
    const res = await post();
    expect(res.status).toBe(200);
    expect(res.headers.get('mcp-session-id')).toBeNull();
    expect(await res.json()).toMatchObject({ jsonrpc: '2.0', id: 1 });
  });

  it('works with the official client over Streamable HTTP', async () => {
    const client = new Client({ name: 'test', version: '1.0.0' }, { versionNegotiation: { mode: { pin: VERSION } } });
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`${app.url}/mcp`), { requestInit: { headers: { Origin: ORIGIN } } }),
    );
    expect(client.getServerVersion()?.name).toBe('mcp-pr-reviewer');
    await client.close();
  });
});

describe('Origin guard', () => {
  it.each([
    ['another site', 'https://evil.example'],
    ['the right host on another port', 'http://127.0.0.1:9999'],
    ['the right host with another scheme', 'https://127.0.0.1:3335'],
    ['an allowed origin used as a prefix', `${ORIGIN}.evil.example`],
    ['a sandboxed iframe', 'null'],
    ['no Origin header at all', undefined],
  ])('403 for %s, before any MCP server exists', async (_name, Origin) => {
    const res = await post({ Origin });
    expect(res.status).toBe(403);
    expect(created).not.toHaveBeenCalled();
  });

  it('403 when a rebound DNS name reaches the loopback address', async () => {
    const { port } = new URL(app.url);
    const status = await new Promise<number | undefined>((resolve, reject) => {
      // fetch không cho đặt header Host nên dùng node:http.
      httpRequest(
        { host: '127.0.0.1', port, path: '/mcp', method: 'POST', headers: { Host: 'evil.example', Origin: ORIGIN } },
        (res) => {
          res.resume();
          resolve(res.statusCode);
        },
      )
        .on('error', reject)
        .end('{}');
    });
    expect(status).toBe(403);
  });
});

describe('protocol checks', () => {
  it.each([
    ['an unknown protocol version', { 'MCP-Protocol-Version': '1999-01-01' }, discover('1999-01-01')],
    ['a version header that contradicts the body', { 'MCP-Protocol-Version': '2025-06-18' }, discover()],
    ['a missing version header', { 'MCP-Protocol-Version': undefined }, discover()],
    ['an Mcp-Method header that contradicts the body', { 'Mcp-Method': 'tools/call' }, discover()],
    ['a missing Mcp-Method header', { 'Mcp-Method': undefined }, discover()],
    ['a body that is not JSON', {}, '{oops'],
  ])('400 for %s', async (_name, headers, body) => {
    expect((await post(headers, body)).status).toBe(400);
    expect(created).not.toHaveBeenCalled();
  });

  it('413 for an oversized body', async () => {
    expect((await post({}, 'x'.repeat(MAX_BODY_BYTES + 1))).status).toBe(413);
  });

  it('405 for anything but POST, 404 outside /mcp', async () => {
    const get = await fetch(`${app.url}/mcp`, { headers: { Origin: ORIGIN } });
    expect(get.status).toBe(405);
    expect(get.headers.get('allow')).toBe('POST');
    expect((await fetch(`${app.url}/admin`, { method: 'POST', headers: { Origin: ORIGIN } })).status).toBe(404);
  });
});
