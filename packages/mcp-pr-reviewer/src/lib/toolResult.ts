import type { CallToolResult } from '@modelcontextprotocol/server';
import { log } from '../log.js';

/**
 * Chạy một tool: kết quả trả cả structuredContent lẫn JSON dạng text (cho client không đọc structuredContent).
 * Lỗi dự kiến thành `isError` để model đọc được và đổi cách làm, thay vì làm hỏng cả request.
 */
export async function toToolResult(name: string, run: () => Promise<Record<string, unknown>>): Promise<CallToolResult> {
  try {
    const structuredContent = await run();
    return { structuredContent, content: [{ type: 'text', text: JSON.stringify(structuredContent) }] };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log(`${name} failed: ${message}`);
    return { isError: true, content: [{ type: 'text', text: `${name} failed: ${message}` }] };
  }
}
