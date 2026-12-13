import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAuditServer } from '../src/server.js';

const FAKE_SECRET = ['planted', 'secret', 'value', '99'].join('-');

let client: Client;
let dir: string;

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'mcp-proto-'));
  await writeFile(path.join(dir, 'leak.ts'), `const client_secret = '${FAKE_SECRET}';\n`);
  await writeFile(path.join(dir, 'Bad.tsx'), `<div onClick={go}>Go</div>\n`);

  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await createAuditServer().connect(serverTransport);
  client = new Client({ name: 'test-client', version: '1.0.0' });
  await client.connect(clientTransport);
});

afterAll(async () => {
  await client.close();
  await rm(dir, { recursive: true, force: true });
});

describe('MCP v2 protocol contract', () => {
  it('lists both tools with input AND output schemas', async () => {
    const { tools } = await client.listTools();
    const byName = Object.fromEntries(tools.map((t) => [t.name, t]));
    expect(Object.keys(byName).sort()).toEqual(['audit_wcag_buttons', 'check_env_leaks']);
    for (const tool of tools) {
      expect(tool.inputSchema.type).toBe('object');
      expect(tool.outputSchema?.type).toBe('object');
      expect(tool.annotations?.readOnlyHint).toBe(true);
    }
  });

  it('check_env_leaks returns structuredContent for a planted secret', async () => {
    const result = await client.callTool({ name: 'check_env_leaks', arguments: { dir } });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toMatchObject({ clean: false, findingCount: 1 });
    expect(JSON.stringify(result)).not.toContain(FAKE_SECRET);
  });

  it('audit_wcag_buttons flags the clickable <div>', async () => {
    const result = await client.callTool({ name: 'audit_wcag_buttons', arguments: { dir } });
    expect(result.structuredContent).toMatchObject({ passed: false, violationCount: 1 });
  });

  it('returns isError (not a crash) for a missing directory', async () => {
    const result = await client.callTool({ name: 'check_env_leaks', arguments: { dir: path.join(dir, 'nope') } });
    expect(result.isError).toBe(true);
    expect(result.content).toEqual([expect.objectContaining({ type: 'text' })]);
    // Server vẫn sống -> gọi tiếp được.
    const again = await client.callTool({ name: 'audit_wcag_buttons', arguments: { dir } });
    expect(again.isError).toBeFalsy();
  });
});