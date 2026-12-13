import type { ModelMessage } from 'ai';

/** Tóm tắt kết quả của mọi tool trong các message role "tool" (kể cả tool chạy sau khi được duyệt). */
export function describeToolResults(messages: readonly ModelMessage[]): string[] {
  const lines: string[] = [];
  for (const message of messages) {
    if (message.role !== 'tool') continue;
    for (const part of message.content) {
      if (part.type !== 'tool-result') continue;
      const output = part.output as { type: string; value?: unknown; reason?: string };
      const ok = output.type === 'text' || output.type === 'json' || output.type === 'content';
      const detail =
        output.type === 'execution-denied'
          ? `bị từ chối${output.reason ? `: ${output.reason}` : ''}`
          : typeof output.value === 'string'
            ? output.value
            : JSON.stringify(output.value);
      const symbol = output.type === 'execution-denied' ? '⊘' : ok ? '✓' : '✗';
      lines.push(`   ${symbol} ${part.toolName}: ${(detail ?? '').replace(/\s+/g, ' ').slice(0, 200)}`);
    }
  }
  return lines;
}
