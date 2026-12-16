import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { tool, type ModelMessage, type ToolSet } from 'ai';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createA11yAgent, MAX_STEPS, PATCH_TOOL } from '../src/agent/agent.js';
import { collectApprovals, PatchInputSchema } from '../src/agent/approvals.js';
import { applyPatch } from '../src/lib/patch.js';
import { scriptedModel } from './helpers.js';

const FILE = 'apps/web/src/components/Like.tsx';
const BEFORE = '<div className="like" onClick={like}>♡</div>';
const AFTER = '<button type="button" className="like" aria-label="Thích bài viết" onClick={like}>♡</button>';

let root: string;

/** Bản thay thế tool MCP propose_a11y_patch: cùng tên, cùng logic applyPatch thật, chạy trên repo tạm. */
function patchTool(): ToolSet {
  return {
    [PATCH_TOOL]: tool({
      description: 'apply patch (test double)',
      inputSchema: PatchInputSchema,
      execute: async (input) => applyPatch(input, root),
    }),
  };
}

const patchCall = {
  toolName: PATCH_TOOL,
  input: { file: FILE, search: BEFORE, replace: AFTER, reason: 'button-name / 2.1.1: clickable div' },
};

const read = () => readFile(path.join(root, FILE), 'utf8');

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'a11y-agent-'));
  await mkdir(path.join(root, 'apps', 'web', 'src', 'components'), { recursive: true });
  await writeFile(path.join(root, FILE), `export const Like = ({ like }: { like: () => void }) => ${BEFORE};\n`);
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('toolApproval: propose_a11y_patch needs a human', () => {
  it('pauses on propose_a11y_patch and does NOT touch the file before approval', async () => {
    const agent = createA11yAgent({ model: scriptedModel([patchCall, { text: 'done' }]), mcpTools: patchTool() });
    const result = await agent.generate({ prompt: 'audit' });

    const { patches, invalid } = collectApprovals(result.content);
    expect(invalid).toEqual([]);
    expect(patches).toHaveLength(1);
    expect(patches[0]?.input.file).toBe(FILE);
    expect(await read()).toContain(BEFORE);
  });

  it('writes the file only after an explicit approval', async () => {
    const agent = createA11yAgent({ model: scriptedModel([patchCall, { text: 'patched' }]), mcpTools: patchTool() });
    const messages: ModelMessage[] = [{ role: 'user', content: 'audit' }];
    const first = await agent.generate({ messages });
    messages.push(...first.responseMessages);
    const [request] = collectApprovals(first.content).patches;

    messages.push({ role: 'tool', content: [{ type: 'tool-approval-response', approvalId: request!.approvalId, approved: true }] });
    const second = await agent.generate({ messages });

    expect(await read()).toContain(AFTER);
    expect(second.text).toBe('patched');
  });

  it('leaves the file untouched when the human rejects', async () => {
    const agent = createA11yAgent({ model: scriptedModel([patchCall, { text: 'ok' }]), mcpTools: patchTool() });
    const messages: ModelMessage[] = [{ role: 'user', content: 'audit' }];
    const first = await agent.generate({ messages });
    messages.push(...first.responseMessages);
    const [request] = collectApprovals(first.content).patches;

    messages.push({
      role: 'tool',
      content: [{ type: 'tool-approval-response', approvalId: request!.approvalId, approved: false, reason: 'no' }],
    });
    await agent.generate({ messages });

    expect(await read()).toContain(BEFORE);
  });

  it('read-only tools run without approval', async () => {
    const scan = vi.fn(async () => ({ clean: true }));
    const agent = createA11yAgent({
      model: scriptedModel([{ toolName: 'scan_env_secrets', input: {} }, { text: 'clean' }]),
      mcpTools: { scan_env_secrets: tool({ description: 'scan', inputSchema: z.object({}), execute: scan }) },
    });
    const result = await agent.generate({ prompt: 'scan' });
    expect(scan).toHaveBeenCalledTimes(1);
    expect(collectApprovals(result.content).patches).toEqual([]);
    expect(result.text).toBe('clean');
  });
});

describe('multi-round approvals keep the whole history (regression #19 from Exercise 2.2)', () => {
  it('applies two patches approved in two rounds', async () => {
    const second = 'apps/web/src/components/Share.tsx';
    await writeFile(path.join(root, second), 'export const Share = () => <div onClick={go}>Chia sẻ</div>;\n');
    const agent = createA11yAgent({
      model: scriptedModel([
        patchCall,
        {
          toolName: PATCH_TOOL,
          input: {
            file: second,
            search: '<div onClick={go}>Chia sẻ</div>',
            replace: '<button type="button" onClick={go}>Chia sẻ</button>',
            reason: 'WCAG 2.1.1',
          },
        },
        { text: 'done' },
      ]),
      mcpTools: patchTool(),
    });

    const messages: ModelMessage[] = [{ role: 'user', content: 'fix all' }];
    let finalText = '';
    for (let round = 1; round <= 4; round++) {
      const result = await agent.generate({ messages });
      messages.push(...result.responseMessages);
      const { patches } = collectApprovals(result.content);
      if (patches.length === 0) {
        finalText = result.text;
        break;
      }
      messages.push({
        role: 'tool',
        content: patches.map((p) => ({ type: 'tool-approval-response' as const, approvalId: p.approvalId, approved: true })),
      });
    }

    expect(finalText).toBe('done');
    expect(await read()).toContain(AFTER);
    expect(await readFile(path.join(root, second), 'utf8')).toContain('<button type="button"');
  });
});

describe('stopWhen: isStepCount(15)', () => {
  it('stops a runaway model that never stops calling tools', async () => {
    const ping = vi.fn(async () => 'pong');
    const agent = createA11yAgent({
      model: scriptedModel([{ toolName: 'ping', input: {} }]),
      mcpTools: { ping: tool({ description: 'ping', inputSchema: z.object({}), execute: ping }) },
    });

    const result = await agent.generate({ prompt: 'loop forever' });
    expect(MAX_STEPS).toBe(15);
    expect(result.steps).toHaveLength(15);
    expect(ping).toHaveBeenCalledTimes(15);
  });
});