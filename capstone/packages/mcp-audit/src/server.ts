import { McpServer } from '@modelcontextprotocol/server';
import { registerPulseAuditTools } from './tools.js';

/** Factory: mỗi transport (stdio / test InMemory) tạo 1 instance riêng. */
export function createPulseAuditServer(): McpServer {
  const server = new McpServer({ name: 's3t-pulse-mcp-audit', version: '1.0.0' });
  registerPulseAuditTools(server);
  return server;
}