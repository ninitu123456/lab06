import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createA11yHttpServer } from '../src/httpServer.js';

let server: Server;
let baseUrl: string;

const INITIALIZE = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'http-test', version: '1.0.0' },
  },
};

function postInitialize(headers: Record<string, string> = {}) {
  return fetch(`${baseUrl}/mcp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...headers,
    },
    body: JSON.stringify(INITIALIZE),
  });
}

beforeAll(async () => {
  server = createA11yHttpServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe('Streamable HTTP transport', () => {
  it('accepts an initialize request from a localhost origin', async () => {
    const res = await postInitialize({ Origin: 'http://localhost:5173' });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('a11y-dev-agent');
  });

  it('rejects a cross-site origin with 403 (DNS rebinding guard)', async () => {
    const res = await postInitialize({ Origin: 'https://evil.example' });
    expect(res.status).toBe(403);
  });

  it('returns 404 outside /mcp', async () => {
    const res = await fetch(`${baseUrl}/admin`, { headers: { Origin: 'http://localhost:5173' } });
    expect(res.status).toBe(404);
  });
});