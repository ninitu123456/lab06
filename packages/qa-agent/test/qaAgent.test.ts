import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { tool, type ModelMessage } from 'ai';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { collectApprovalRequests } from '../src/approvals.js';
import { createQaAgent, MAX_STEPS } from '../src/qaAgent.js';
import { resolveInsideRoot } from '../src/tools/applyPatch.js';
import { scriptedModel } from './helpers.js';

const BEFORE = '<div className="like" onClick={like}>Like</div>';
const AFTER = '<button type="button" onClick={like}>Like</button>';

let root: string;
beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'qa-agent-'));
  await writeFile(path.join(root, 'Card.tsx'), `export const Card = () => ${BEFORE};\n`);
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const patchCall = {
  toolName: 'applyPatch',
  input: { file: 'Card.tsx', search: BEFORE, replace: AFTER, reason: 'WCAG 2.1.1: clickable div -> button' },
};

describe('toolApproval (human-in-the-loop)', () => {
  it('pauses on applyPatch and does NOT touch the file without approval', async () => {
    const agent = createQaAgent({ model: scriptedModel([patchCall, { text: 'done' }]), mcpTools: {}, patchRoot: root });
    const result = await agent.generate({ prompt: 'fix it' });

    const pending = collectApprovalRequests(result.content);
    expect(pending).toHaveLength(1);
    expect(pending[0]?.input.file).toBe('Card.tsx');
    expect(await readFile(path.join(root, 'Card.tsx'), 'utf8')).toContain(BEFORE);
  });

  it('writes the file only after an explicit approval response', async () => {
    const agent = createQaAgent({ model: scriptedModel([patchCall, { text: 'patched' }]), mcpTools: {}, patchRoot: root });
    const messages: ModelMessage[] = [{ role: 'user', content: 'fix it' }];
    const first = await agent.generate({ messages });
    messages.push(...first.response.messages);
    const [request] = collectApprovalRequests(first.content);

    messages.push({ role: 'tool', content: [{ type: 'tool-approval-response', approvalId: request!.approvalId, approved: true }] });
    await agent.generate({ messages });

    expect(await readFile(path.join(root, 'Card.tsx'), 'utf8')).toContain(AFTER);
  });

  it('leaves the file untouched when the human denies', async () => {
    const agent = createQaAgent({ model: scriptedModel([patchCall, { text: 'ok' }]), mcpTools: {}, patchRoot: root });
    const messages: ModelMessage[] = [{ role: 'user', content: 'fix it' }];
    const first = await agent.generate({ messages });
    messages.push(...first.response.messages);
    const [request] = collectApprovalRequests(first.content);

    messages.push({ role: 'tool', content: [{ type: 'tool-approval-response', approvalId: request!.approvalId, approved: false }] });
    await agent.generate({ messages });

    expect(await readFile(path.join(root, 'Card.tsx'), 'utf8')).toContain(BEFORE);
  });
});

describe('stopWhen: isStepCount(15)', () => {
  it('stops a runaway model that never stops calling tools', async () => {
    const ping = vi.fn(async () => 'pong');
    const pingTool = tool({ description: 'ping', inputSchema: z.object({}), execute: ping });
    const agent = createQaAgent({ model: scriptedModel([{ toolName: 'ping', input: {} }]), mcpTools: { ping: pingTool }, patchRoot: root });

    const result = await agent.generate({ prompt: 'loop forever' });
    expect(MAX_STEPS).toBe(15);
    expect(result.steps).toHaveLength(15);
    expect(ping).toHaveBeenCalledTimes(15);
  });
});

describe('applyPatch sandbox', () => {
  it('refuses path traversal outside the patch root', () => {
    expect(() => resolveInsideRoot(root, '../../apps/api/.env')).toThrow(/outside the patch root/);
    expect(() => resolveInsideRoot(root, path.resolve('/etc/passwd'))).toThrow(/outside the patch root/);
  });

  it('refuses non-source files', () => {
    expect(() => resolveInsideRoot(root, '.env.ts.bak')).toThrow(/only/);
  });
});