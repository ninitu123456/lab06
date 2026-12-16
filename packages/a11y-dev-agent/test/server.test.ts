import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createA11yServer, SERVER_NAME, SERVER_VERSION } from '../src/server.js';

let client: Client;

beforeAll(async () => {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await createA11yServer().connect(serverTransport);
  client = new Client({ name: 'test-client', version: '1.0.0' });
  await client.connect(clientTransport);
});

afterAll(async () => {
  await client.close();
});

describe('a11y-dev-agent MCP server', () => {
  it('completes the MCP handshake and reports its name/version', () => {
    expect(client.getServerVersion()).toMatchObject({ name: SERVER_NAME, version: SERVER_VERSION });
  });

  it('sends usage instructions to the client', () => {
    expect(client.getInstructions()).toContain('propose_a11y_patch');
  });

  it('exposes the read-only tools with input and output schemas', async () => {
    const { tools } = await client.listTools();
    for (const name of ['scan_env_secrets', 'audit_wcag_route']) {
      const tool = tools.find((t) => t.name === name);
      expect(tool, name).toBeDefined();
      expect(tool?.inputSchema.type).toBe('object');
      expect(tool?.outputSchema?.type).toBe('object');
      expect(tool?.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
    }
  });

  it('scan_env_secrets returns isError (not a crash) for a missing directory', async () => {
    const result = await client.callTool({ name: 'scan_env_secrets', arguments: { dir: 'does/not/exist-hw2' } });
    expect(result.isError).toBe(true);
  });

  it('audit_wcag_route refuses non-local hosts without launching a browser', async () => {
    const result = await client.callTool({ name: 'audit_wcag_route', arguments: { url: 'https://example.com/' } });
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result.content)).toContain('Host not allowed');
  });
});