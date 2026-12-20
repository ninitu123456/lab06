import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPulseAuditServer } from '../src/server.js';
import { PLANTED } from './helpers.js';

let client: Client;
let dir: string;

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'pulse-proto-'));
  await mkdir(path.join(dir, 'routes'));
  await writeFile(path.join(dir, 'routes', 'bad.ts'), "router.delete('/:id', async (req, res) => {});\n");
  await writeFile(path.join(dir, 'api.ts'), `export const BASE = '${PLANTED.herokuUrl}';\n`);
  await writeFile(
    path.join(dir, 'tools.ts'),
    "defineTool({ name: 'sign_petition', annotations: { consequentialHint: true }, async run() { await deps.confirm(p); await deps.signPetition(id); } }),\n",
  );

  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await createPulseAuditServer().connect(serverTransport);
  client = new Client({ name: 'test-client', version: '1.0.0' });
  await client.connect(clientTransport);
});

afterAll(async () => {
  await client.close();
  await rm(dir, { recursive: true, force: true });
});

describe('MCP v2 protocol contract', () => {
  it('lists 3 read-only tools, each with input AND output schemas', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      'audit_api_guards',
      'audit_forbidden_patterns',
      'audit_webmcp_consent',
    ]);
    for (const tool of tools) {
      expect(tool.inputSchema.type).toBe('object');
      expect(tool.outputSchema?.type).toBe('object');
      expect(tool.annotations?.readOnlyHint).toBe(true);
    }
  });

  it('returns structuredContent for planted defects', async () => {
    const forbidden = await client.callTool({ name: 'audit_forbidden_patterns', arguments: { dir } });
    expect(forbidden.structuredContent).toMatchObject({ clean: false, findingCount: 1 });

    const guards = await client.callTool({ name: 'audit_api_guards', arguments: { dir: path.join(dir, 'routes') } });
    expect(guards.structuredContent).toMatchObject({ passed: false, routeCount: 1 });

    const consent = await client.callTool({ name: 'audit_webmcp_consent', arguments: { file: path.join(dir, 'tools.ts') } });
    expect(consent.structuredContent).toMatchObject({ passed: true });
  });

  it('returns isError (not a crash) for a wrong path, then keeps serving', async () => {
    const result = await client.callTool({ name: 'audit_api_guards', arguments: { dir: path.join(dir, 'nope') } });
    expect(result.isError).toBe(true);
    expect(result.content).toEqual([expect.objectContaining({ type: 'text' })]);

    const again = await client.callTool({ name: 'audit_forbidden_patterns', arguments: { dir } });
    expect(again.isError).toBeFalsy();
  });
});