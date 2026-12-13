import { describe, expect, it } from 'vitest';
import { describeToolResults } from '../src/transcript.js';

describe('describeToolResults', () => {
  it('prints successes, errors and denials of tool results', () => {
    const lines = describeToolResults([
      { role: 'user', content: 'x' },
      {
        role: 'tool',
        content: [
          { type: 'tool-result', toolCallId: '1', toolName: 'applyPatch', output: { type: 'text', value: 'Patched A.tsx' } },
          { type: 'tool-result', toolCallId: '2', toolName: 'applyPatch', output: { type: 'error-text', value: 'Refused: file not found' } },
          { type: 'tool-result', toolCallId: '3', toolName: 'applyPatch', output: { type: 'execution-denied' } },
        ],
      },
    ]);
    expect(lines).toEqual([
      '   ✓ applyPatch: Patched A.tsx',
      '   ✗ applyPatch: Refused: file not found',
      '   ⊘ applyPatch: bị từ chối',
    ]);
  });
});
