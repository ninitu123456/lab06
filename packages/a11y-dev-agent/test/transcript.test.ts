import type { ModelMessage } from 'ai';
import { describe, expect, it } from 'vitest';
import { describeToolResult, extractToolResults } from '../src/agent/transcript.js';

const messages: ModelMessage[] = [
  { role: 'user', content: 'audit' },
  {
    role: 'tool',
    content: [
      {
        type: 'tool-result',
        toolCallId: 'c1',
        toolName: 'scan_env_secrets',
        output: {
          type: 'json',
          value: {
            content: [{ type: 'text', text: 'Clean: 3 file(s) scanned' }],
            structuredContent: { dir: 'apps/web', filesScanned: 3, findings: [] },
          },
        },
      },
      {
        type: 'tool-result',
        toolCallId: 'c2',
        toolName: 'propose_a11y_patch',
        output: { type: 'execution-denied', reason: 'The user rejected this patch.' },
      },
      {
        type: 'tool-result',
        toolCallId: 'c3',
        toolName: 'audit_wcag_route',
        output: { type: 'json', value: { isError: true, content: [{ type: 'text', text: 'Audit failed: ECONNREFUSED' }] } },
      },
      {
        type: 'tool-result',
        toolCallId: 'c4',
        toolName: 'search_source',
        output: { type: 'json', value: { query: 'like', matches: [] } },
      },
    ],
  },
];

describe('extractToolResults', () => {
  it('reads MCP results, denials, MCP errors and local tool results', () => {
    expect(extractToolResults(messages)).toEqual([
      {
        toolCallId: 'c1',
        toolName: 'scan_env_secrets',
        status: 'ok',
        structured: { dir: 'apps/web', filesScanned: 3, findings: [] },
        text: 'Clean: 3 file(s) scanned',
      },
      { toolCallId: 'c2', toolName: 'propose_a11y_patch', status: 'denied', text: 'The user rejected this patch.' },
      {
        toolCallId: 'c3',
        toolName: 'audit_wcag_route',
        status: 'error',
        structured: undefined,
        text: 'Audit failed: ECONNREFUSED',
      },
      { toolCallId: 'c4', toolName: 'search_source', status: 'ok', structured: { query: 'like', matches: [] }, text: undefined },
    ]);
  });
});

describe('describeToolResult', () => {
  it('prints one symbol per status', () => {
    const lines = extractToolResults(messages).map(describeToolResult);
    expect(lines[0]).toMatch(/✓ scan_env_secrets/);
    expect(lines[1]).toMatch(/⊘ propose_a11y_patch/);
    expect(lines[2]).toMatch(/✗ audit_wcag_route/);
  });
});