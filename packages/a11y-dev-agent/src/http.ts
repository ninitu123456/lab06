import { createA11yHttpServer, MCP_PATH } from './httpServer.js';
import { log } from './log.js';

const PORT = Number(process.env.MCP_PORT ?? 3334);
const HOST = '127.0.0.1'; // chỉ loopback — không lộ ra mạng LAN

createA11yHttpServer().listen(PORT, HOST, () => {
  log(`Streamable HTTP listening on http://${HOST}:${PORT}${MCP_PATH}`);
});