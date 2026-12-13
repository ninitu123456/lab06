import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { tool, type ModelMessage } from 'ai';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { collectApprovalRequests } from '../src/approvals.js';
import { createQaAgent, MAX_STEPS } from '../src/qaAgent.js';
import { applyPatchToFile, resolveInsideRoot } from '../src/tools/applyPatch.js';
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
    messages.push(...first.responseMessages);
    const [request] = collectApprovalRequests(first.content);

    messages.push({ role: 'tool', content: [{ type: 'tool-approval-response', approvalId: request!.approvalId, approved: true }] });
    await agent.generate({ messages });

    expect(await readFile(path.join(root, 'Card.tsx'), 'utf8')).toContain(AFTER);
  });

  it('leaves the file untouched when the human denies', async () => {
    const agent = createQaAgent({ model: scriptedModel([patchCall, { text: 'ok' }]), mcpTools: {}, patchRoot: root });
    const messages: ModelMessage[] = [{ role: 'user', content: 'fix it' }];
    const first = await agent.generate({ messages });
    messages.push(...first.responseMessages);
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
describe('applyPatch syntax guard', () => {
  it('refuses a patch that only swaps the opening tag (leaves a dangling </div>)', async () => {
    await writeFile(path.join(root, 'Share.tsx'), 'export const S = () => (\n  <div className="share" onClick={go}>\n    Chia sẻ\n  </div>\n);\n');
    await expect(
      applyPatchToFile(root, {
        file: 'Share.tsx',
        search: '<div className="share" onClick={go}>',
        replace: '<button type="button" className="share" onClick={go}>',
        reason: 'WCAG',
      }),
    ).rejects.toThrow(/would break/);
    expect(await readFile(path.join(root, 'Share.tsx'), 'utf8')).toContain('<div className="share"');
  });

  it('accepts a patch that replaces the whole element', async () => {
    await writeFile(path.join(root, 'Share.tsx'), 'export const S = () => <div className="share" onClick={go}>Chia sẻ</div>;\n');
    await applyPatchToFile(root, {
      file: 'Share.tsx',
      search: '<div className="share" onClick={go}>Chia sẻ</div>',
      replace: '<button type="button" className="share" onClick={go}>Chia sẻ</button>',
      reason: 'WCAG',
    });
    expect(await readFile(path.join(root, 'Share.tsx'), 'utf8')).toContain('<button type="button"');
  });
});

describe('multi-round approvals (regression: AI_MissingToolResultsError)', () => {
  it('keeps approved tool results across rounds and patches both files', async () => {
    await writeFile(path.join(root, 'A.tsx'), 'export const A = () => <div onClick={a}>A</div>;\n');
    await writeFile(path.join(root, 'B.tsx'), 'export const B = () => <div onClick={b}>B</div>;\n');
    const patch = (file: string, fn: string, label: string) => ({
      toolName: 'applyPatch',
      input: {
        file,
        search: `<div onClick={${fn}}>${label}</div>`,
        replace: `<button type="button" onClick={${fn}}>${label}</button>`,
        reason: 'WCAG 2.1.1',
      },
    });
    const agent = createQaAgent({
      model: scriptedModel([patch('A.tsx', 'a', 'A'), patch('B.tsx', 'b', 'B'), { text: 'done' }]),
      mcpTools: {},
      patchRoot: root,
    });

    const messages: ModelMessage[] = [{ role: 'user', content: 'fix all' }];
    let finalText = '';
    for (let round = 1; round <= 4; round++) {
      const result = await agent.generate({ messages });
      messages.push(...result.responseMessages);
      const pending = collectApprovalRequests(result.content);
      if (pending.length === 0) {
        finalText = result.text;
        break;
      }
      messages.push({
        role: 'tool',
        content: pending.map((p) => ({ type: 'tool-approval-response' as const, approvalId: p.approvalId, approved: true })),
      });
    }

    expect(finalText).toBe('done');
    expect(await readFile(path.join(root, 'A.tsx'), 'utf8')).toContain('<button type="button"');
    expect(await readFile(path.join(root, 'B.tsx'), 'utf8')).toContain('<button type="button"');
  });
});

describe('applyPatch path errors', () => {
  it('tells the model the path must be relative to the patch root', async () => {
    await expect(
      applyPatchToFile(root, { file: 'apps/web/src/Card.tsx', search: 'x', replace: 'y', reason: 'r' }),
    ).rejects.toThrow(/relative to the patch root/);
  });
});
