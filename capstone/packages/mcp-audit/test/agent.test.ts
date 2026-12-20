import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tool, type ModelMessage } from 'ai';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { resolveInsideRoot } from '../src/agent/applyPatch.js';
import { collectApprovalRequests } from '../src/agent/approvals.js';
import { connectAuditServer, type ConnectedMcp } from '../src/agent/mcpClient.js';
import { buildQaPrompt, createQaAgent, MAX_STEPS } from '../src/agent/qaAgent.js';
import { scriptedModel } from './helpers.js';

const BEFORE = "router.delete('/:id', async (req, res) => { res.json({ ok: true }); });";
const AFTER = "router.delete('/:id', authGuard, async (req, res) => { res.json({ ok: true }); });";

let root: string;
beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'pulse-agent-'));
  await writeFile(path.join(root, 'routes.ts'), `${BEFORE}\n`);
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const patchCall = {
  toolName: 'applyPatch',
  input: { file: 'routes.ts', search: BEFORE, replace: AFTER, reason: 'Slide 44: write route without Bearer guard' },
};

async function firstRound(approved: boolean) {
  const agent = createQaAgent({ model: scriptedModel([patchCall, { text: 'done' }]), mcpTools: {}, patchRoot: root });
  const messages: ModelMessage[] = [{ role: 'user', content: 'fix it' }];
  const first = await agent.generate({ messages });
  messages.push(...first.responseMessages);
  const [request] = collectApprovalRequests(first.content);
  if (!request) throw new Error('expected an approval request');
  messages.push({ role: 'tool', content: [{ type: 'tool-approval-response', approvalId: request.approvalId, approved }] });
  await agent.generate({ messages });
}

describe('toolApproval (human-in-the-loop)', () => {
  it('pauses on applyPatch and does NOT touch the file before approval', async () => {
    const agent = createQaAgent({ model: scriptedModel([patchCall, { text: 'done' }]), mcpTools: {}, patchRoot: root });
    const result = await agent.generate({ prompt: 'fix it' });
    expect(collectApprovalRequests(result.content)).toHaveLength(1);
    expect(await readFile(path.join(root, 'routes.ts'), 'utf8')).toContain(BEFORE);
  });

  it('writes only after an explicit approval', async () => {
    await firstRound(true);
    expect(await readFile(path.join(root, 'routes.ts'), 'utf8')).toContain(AFTER);
  });

  it('leaves the file untouched when the human denies', async () => {
    await firstRound(false);
    expect(await readFile(path.join(root, 'routes.ts'), 'utf8')).toContain(BEFORE);
  });
});

describe('stopWhen: isStepCount(15)', () => {
  it('stops a runaway model that never stops calling tools', async () => {
    const ping = vi.fn(async () => 'pong');
    const pingTool = tool({ description: 'ping', inputSchema: z.object({}), execute: ping });
    const agent = createQaAgent({
      model: scriptedModel([{ toolName: 'ping', input: {} }]),
      mcpTools: { ping: pingTool },
      patchRoot: root,
    });
    const result = await agent.generate({ prompt: 'loop forever' });
    expect(MAX_STEPS).toBe(15);
    expect(result.steps).toHaveLength(15);
    expect(ping).toHaveBeenCalledTimes(15);
  });
});

describe('applyPatch sandbox', () => {
  it('refuses traversal, env files and non-source files', () => {
    expect(() => resolveInsideRoot(root, '../../secrets/x.ts')).toThrow(/outside the patch root/);
    expect(() => resolveInsideRoot(root, 'api/.env.ts')).toThrow(/env files/);
    expect(() => resolveInsideRoot(root, 'api/package.json')).toThrow(/only/);
  });
});

describe('agent + real MCP server over stdio', () => {
  let mcp: ConnectedMcp;
  const capstoneRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

  beforeAll(async () => {
    mcp = await connectAuditServer();
  }, 60_000);
  afterAll(async () => {
    await mcp?.close();
  });

  it('exposes exactly the 3 audit tools', () => {
    expect(Object.keys(mcp.tools).sort()).toEqual(['audit_api_guards', 'audit_forbidden_patterns', 'audit_webmcp_consent']);
    expect(buildQaPrompt(capstoneRoot)).toContain(path.join(capstoneRoot, 'apps'));
  });

  it('the agent audits the real WebMCP tools file through MCP and gets PASSED', async () => {
    const file = path.join(capstoneRoot, 'apps', 'web', 'src', 'webmcp', 'tools.ts');
    const agent = createQaAgent({
      model: scriptedModel([{ toolName: 'audit_webmcp_consent', input: { file } }, { text: 'done' }]),
      mcpTools: mcp.tools,
      patchRoot: path.join(capstoneRoot, 'apps'),
    });
    const result = await agent.generate({ prompt: 'audit' });
    expect(JSON.stringify(result.steps[0]?.toolResults[0]?.output)).toContain('PASSED');
  }, 60_000);
});