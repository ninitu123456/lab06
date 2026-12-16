import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { log } from './log.js';
import { createA11yServer } from './server.js';

// stdout = kênh JSON-RPC thuần; log chỉ đi stderr.
const server = createA11yServer();
await server.connect(new StdioServerTransport());
log('stdio transport ready');