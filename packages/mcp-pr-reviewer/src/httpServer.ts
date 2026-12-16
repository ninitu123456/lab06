import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { localhostHostValidation, toNodeHandler } from '@modelcontextprotocol/node';
import { createMcpHandler, type McpServer } from '@modelcontextprotocol/server';
import { log } from './log.js';

export const MCP_PATH = '/mcp';
/** Tool chỉ nhận vài tham số ngắn: request lớn hơn mức này chắc chắn không phải request thật. */
export const MAX_BODY_BYTES = 64 * 1024;

export interface McpHttpOptions {
  allowedOrigins: readonly string[];
  createServer: () => McpServer;
}

function reject(res: ServerResponse, status: number, message: string, headers: Record<string, string> = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  res.end(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32_000, message } }));
}

/**
 * MCP Streamable HTTP không giữ trạng thái (giao thức 2026-07-28), chỉ phục vụ POST /mcp.
 *
 * Thứ tự kiểm tra: Origin, Host, đường dẫn, method, rồi mới đọc body. Origin phải so khớp cả scheme, host và port.
 * `localhostOriginValidation` của SDK không đủ: nó bỏ qua port và cho qua request không có Origin.
 */
export function createMcpHttpServer({ allowedOrigins, createServer: createMcpServer }: McpHttpOptions): Server {
  const validateHost = localhostHostValidation();
  // 'reject': chỉ nhận giao thức 2026-07-28. SDK kiểm tra MCP-Protocol-Version và Mcp-Method khớp với body.
  const handler = createMcpHandler(() => createMcpServer(), {
    legacy: 'reject',
    maxRequestBodySize: MAX_BODY_BYTES,
    onerror: (error) => log(`MCP request refused: ${error.message}`),
  });
  const handle = toNodeHandler(handler, { maxRequestBodySize: MAX_BODY_BYTES });

  return createServer((req: IncomingMessage, res: ServerResponse) => {
    const { origin } = req.headers;
    if (!origin || !allowedOrigins.includes(origin)) {
      log(`refused ${req.method}: origin ${origin ? 'not allowed' : 'missing'}`);
      reject(res, 403, 'Forbidden: Origin is not allowed');
      return;
    }
    if (!validateHost(req, res)) return;
    if (req.url !== MCP_PATH) {
      reject(res, 404, 'Not found');
      return;
    }
    if (req.method !== 'POST') {
      reject(res, 405, 'Method not allowed', { Allow: 'POST' });
      return;
    }
    handle(req, res).catch((error: unknown) => {
      log(`HTTP handler error: ${error instanceof Error ? error.message : String(error)}`);
      if (!res.headersSent) reject(res, 500, 'Internal error');
    });
  });
}
