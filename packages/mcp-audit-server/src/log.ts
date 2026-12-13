/**
 * Logger duy nhất của MCP server.
 * stdio transport dùng stdout cho JSON-RPC frame -> MỌI log phải ra stderr.
 * Cấm console.log trong package này (ESLint chặn).
 */
export const log = (message: string): void => {
  console.error(`[mcp-audit-server] ${message}`);
};