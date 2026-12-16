import { describe, expect, it } from 'vitest';
import { collectApprovals } from '../src/agent/approvals.js';

const request = (approvalId: string, toolName: string, input: unknown) => ({
  type: 'tool-approval-request',
  approvalId,
  toolCall: { toolCallId: `call-${approvalId}`, toolName, input },
});

describe('collectApprovals', () => {
  it('returns validated patch requests with their toolCallId', () => {
    const { patches, invalid } = collectApprovals([
      { type: 'text' },
      request('a1', 'propose_a11y_patch', { file: 'a.tsx', search: 'x', replace: 'y', reason: 'r' }),
    ]);
    expect(invalid).toEqual([]);
    expect(patches).toEqual([
      { approvalId: 'a1', toolCallId: 'call-a1', input: { file: 'a.tsx', search: 'x', replace: 'y', reason: 'r' } },
    ]);
  });

  it('puts malformed input from the LLM into `invalid` instead of showing it', () => {
    const { patches, invalid } = collectApprovals([request('a2', 'propose_a11y_patch', { file: 'a.tsx', search: '' })]);
    expect(patches).toEqual([]);
    expect(invalid).toHaveLength(1);
    expect(invalid[0]).toMatchObject({ approvalId: 'a2', toolName: 'propose_a11y_patch' });
  });

  it('flags unexpected tools asking for approval', () => {
    const { invalid } = collectApprovals([request('a3', 'delete_everything', {})]);
    expect(invalid).toEqual([{ approvalId: 'a3', toolName: 'delete_everything', problem: 'unexpected tool asked for approval' }]);
  });
});