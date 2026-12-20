import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { log } from './log.js';
import { createPulseAuditServer } from './server.js';

// stdout = kênh JSON-RPC thuần; log chỉ đi stderr.
const server = createPulseAuditServer();
await server.connect(new StdioServerTransport());
log('stdio transport ready');