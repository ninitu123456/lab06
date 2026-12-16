import { createServer, type Server } from 'node:http';
import {
  localhostHostValidation,
  localhostOriginValidation,
  NodeStreamableHTTPServerTransport,
} from '@modelcontextprotocol/node';
import { log } from './log.js';
import { createA11yServer } from './server.js';

export const MCP_PATH = '/mcp';

/**
 * HTTP server (chưa listen) phục vụ MCP Streamable HTTP tại /mcp.
 * - Host/Origin không phải localhost -> 403 (chống DNS rebinding: trang web lạ gọi vào tool ghi file)
 * - Stateless: mỗi request một McpServer + transport, đóng khi response kết thúc
 */
export function createA11yHttpServer(): Server {
  const validateHost = localhostHostValidation();
  const validateOrigin = localhostOriginValidation();

  return createServer(async (req, res) => {
    if (!validateHost(req, res) || !validateOrigin(req, res)) {
      log(`rejected ${req.method} ${req.url} origin=${req.headers.origin ?? '-'}`);
      return;
    }
    if (req.url !== MCP_PATH) {
      res.writeHead(404).end();
      return;
    }

    const server = createA11yServer();
    const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on('close', () => {
      void transport.close();
      void server.close();
    });

    try {
      await server.connect(transport);
      await transport.handleRequest(req, res);
    } catch (error) {
      log(`HTTP handler error: ${error instanceof Error ? error.message : String(error)}`);
      if (!res.headersSent) res.writeHead(500).end();
    }
  });
}