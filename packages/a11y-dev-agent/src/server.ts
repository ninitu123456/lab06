import { McpServer } from '@modelcontextprotocol/server';
import { registerAuditWcagRoute } from './tools/auditWcagRoute.js';
import { registerProposeA11yPatch } from './tools/proposeA11yPatch.js';
import { registerScanEnvSecrets } from './tools/scanEnvSecrets.js';

export const SERVER_NAME = 'a11y-dev-agent';
export const SERVER_VERSION = '1.0.0';

/**
 * Factory: mỗi transport (stdio / HTTP / test) tạo một instance riêng.
 * Tools: scan_env_secrets (read-only) · audit_wcag_route (read-only) · propose_a11y_patch (MUTATING)
 */
export function createA11yServer(): McpServer {
  const server = new McpServer(
    { name: SERVER_NAME, version: SERVER_VERSION },
    {
      instructions:
        'Web-dev QA server. Use scan_env_secrets to find leaked secrets, audit_wcag_route to audit a running page, ' +
        'and propose_a11y_patch ONLY after the user approves a concrete fix.',
    },
  );
  registerScanEnvSecrets(server);
  registerAuditWcagRoute(server);
  registerProposeA11yPatch(server);
  return server;
}