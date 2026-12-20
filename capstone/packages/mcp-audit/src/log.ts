/**
 * Logger duy nhất của MCP server: stdio transport dùng stdout cho JSON-RPC
 * -> mọi log phải ra stderr (ESLint chặn console.log).
 */
export const log = (message: string): void => {
  console.error(`[pulse-mcp-audit] ${message}`);
};