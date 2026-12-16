import { loadServerConfig } from './config.js';
import { createMcpHttpServer, MCP_PATH } from './httpServer.js';
import { log } from './log.js';
import { createReviewerServer } from './server.js';

const HOST = '127.0.0.1'; // chỉ loopback, không lộ ra mạng ngoài
const config = loadServerConfig();

createMcpHttpServer({ allowedOrigins: config.MCP_ALLOWED_ORIGINS, createServer: createReviewerServer }).listen(
  config.MCP_PORT,
  HOST,
  () => log(`Streamable HTTP listening on http://${HOST}:${config.MCP_PORT}${MCP_PATH}`),
);
