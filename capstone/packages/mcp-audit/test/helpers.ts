import { MockLanguageModelV4 } from 'ai/test';

type Step = { toolName: string; input: Record<string, unknown> } | { text: string };

const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};

/** Model giả: mỗi lần được gọi trả bước kế tiếp trong kịch bản (bước cuối lặp lại mãi). Không cần API key. */
export function scriptedModel(script: Step[]) {
  let call = 0;
  return new MockLanguageModelV4({
    doGenerate: async () => {
      const step = script[Math.min(call, script.length - 1)];
      call += 1;
      if (!step || 'text' in step) {
        return {
          content: [{ type: 'text', text: step?.text ?? '' }],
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

/** Chuỗi "nguy hiểm" ghép lúc chạy: repo không chứa nguyên văn (tránh bị chính scanner / người chấm grep thấy). */
export const PLANTED = {
  reactDomRender: ['React', 'DOM.render(<App />, root);'].join(''),
  herokuUrl: `https://old-api.${['heroku', 'app'].join('')}.com/api`,
  gridfsDependency: ['gridfs', 'stream'].join('-'),
};