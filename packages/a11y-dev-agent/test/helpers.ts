import { MockLanguageModelV4 } from 'ai/test';

export type ScriptStep = { toolName: string; input: Record<string, unknown> } | { text: string };

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};

/** Model giả: mỗi lần được gọi trả về bước kế tiếp trong kịch bản (bước cuối lặp lại mãi). */
export function scriptedModel(script: ScriptStep[]) {
  let call = 0;
  return new MockLanguageModelV4({
    doGenerate: async () => {
      const step = script[Math.min(call, script.length - 1)]!;
      call += 1;
      if ('text' in step) {
        return {
          content: [{ type: 'text', text: step.text }],
          finishReason: { unified: 'stop', raw: 'stop' },
          usage,
          warnings: [],
        };
      }
      return {
        content: [{ type: 'tool-call', toolCallId: `call-${call}`, toolName: step.toolName, input: JSON.stringify(step.input) }],
        finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
        usage,
        warnings: [],
      };
    },
  });
}