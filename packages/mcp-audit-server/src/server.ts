import { McpServer } from '@modelcontextprotocol/server';
import { registerAuditWcagButtons } from './tools/auditWcagButtons.js';
import { registerCheckEnvLeaks } from './tools/checkEnvLeaks.js';

/** Factory: mỗi transport (stdio / HTTP / test) tạo một instance riêng. */
export function createAuditServer(): McpServer {
  const server = new McpServer({ name: 'mcp-audit-server', version: '2.0.0' });
  registerCheckEnvLeaks(server);
  registerAuditWcagButtons(server);
  return server;
}