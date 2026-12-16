import type { ModelMessage } from 'ai';

export type ToolResultStatus = 'ok' | 'error' | 'denied';

export interface ToolResultSummary {
  toolCallId: string;
  toolName: string;
  status: ToolResultStatus;
  /** structuredContent của tool MCP, hoặc giá trị trả về của tool cục bộ. */
  structured?: unknown;
  /** Text đầu tiên (thông báo lỗi / tóm tắt) nếu có. */
  text?: string;
}

interface McpCallResult {
  isError?: boolean;
  structuredContent?: unknown;
  content?: Array<{ type: string; text?: string }>;
}

function isMcpCallResult(value: unknown): value is McpCallResult {
  return typeof value === 'object' && value !== null && ('content' in value || 'structuredContent' in value);
}

/** Gom kết quả của mọi tool trong các message role "tool" (kể cả tool chạy sau khi được duyệt). */
export function extractToolResults(messages: readonly ModelMessage[]): ToolResultSummary[] {
  const results: ToolResultSummary[] = [];
  for (const message of messages) {
    if (message.role !== 'tool') continue;
    for (const part of message.content) {
      if (part.type !== 'tool-result') continue;
      const output = part.output as { type: string; value?: unknown; reason?: string };
      const base = { toolCallId: part.toolCallId, toolName: part.toolName };

      if (output.type === 'execution-denied') {
        results.push({ ...base, status: 'denied', text: output.reason });
        continue;
      }
      if (output.type === 'error-text' || output.type === 'error-json') {
        results.push({ ...base, status: 'error', text: String(output.value ?? '') });
        continue;
      }

      const value = output.value;
      if (isMcpCallResult(value)) {
        const text = value.content?.find((c) => c.type === 'text')?.text;
        results.push({ ...base, status: value.isError ? 'error' : 'ok', structured: value.structuredContent, text });
      } else {
        results.push({ ...base, status: 'ok', structured: value, text: typeof value === 'string' ? value : undefined });
      }
    }
  }
  return results;
}

/** 1 dòng log cho mỗi kết quả tool. */
export function describeToolResult(result: ToolResultSummary): string {
  const symbol = result.status === 'ok' ? '✓' : result.status === 'denied' ? '⊘' : '✗';
  const detail = (result.text ?? (result.structured ? JSON.stringify(result.structured) : '')).replace(/\s+/g, ' ');
  return `   ${symbol} ${result.toolName}: ${detail.slice(0, 160)}`;
}