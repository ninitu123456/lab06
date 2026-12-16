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

  it('exposes scan_env_secrets as a read-only tool with input and output schemas', async () => {
    const { tools } = await client.listTools();
    const tool = tools.find((t) => t.name === 'scan_env_secrets');
    expect(tool).toBeDefined();
    expect(tool?.inputSchema.type).toBe('object');
    expect(tool?.outputSchema?.type).toBe('object');
    expect(tool?.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
  });

  it('returns isError (not a crash) for a missing directory', async () => {
    const result = await client.callTool({ name: 'scan_env_secrets', arguments: { dir: 'does/not/exist-hw2' } });
    expect(result.isError).toBe(true);
  });
});