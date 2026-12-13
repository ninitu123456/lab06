import { createServer } from 'node:http';
import {
  localhostHostValidation,
  localhostOriginValidation,
  NodeStreamableHTTPServerTransport,
} from '@modelcontextprotocol/node';
import { log } from './log.js';
import { createAuditServer } from './server.js';

const PORT = Number(process.env.MCP_PORT ?? 3333);
const HOST = '127.0.0.1'; // chỉ loopback — không lộ ra mạng LAN

// Guard tự trả 403 khi Host/Origin không phải localhost (chống DNS rebinding).
const validateHost = localhostHostValidation();
const validateOrigin = localhostOriginValidation();

createServer(async (req, res) => {
  if (!validateHost(req, res) || !validateOrigin(req, res)) {
    log(`rejected ${req.method} ${req.url} origin=${req.headers.origin ?? '-'}`);
    return;
  }
  if (req.url !== '/mcp') {
    res.writeHead(404).end();
    return;
  }
  // Stateless: mỗi request một server + transport.
  const server = createAuditServer();
  const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on('close', () => {
    void transport.close();
    void server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res);
}).listen(PORT, HOST, () => {
  log(`Streamable HTTP listening on http://${HOST}:${PORT}/mcp`);
});