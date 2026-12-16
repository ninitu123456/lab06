import { loadServerConfig } from './config.js';
import { createMcpHttpServer, MCP_PATH } from './httpServer.js';
import { createGitHubReader } from './lib/github.js';
import { log } from './log.js';
import { createReviewerServer } from './server.js';

const HOST = '127.0.0.1'; // chỉ loopback, không lộ ra mạng ngoài
const config = loadServerConfig();
const github = createGitHubReader({
  apiUrl: config.GITHUB_API_URL,
  repository: config.GITHUB_REPOSITORY,
  token: config.GITHUB_TOKEN,
});

createMcpHttpServer({ allowedOrigins: config.MCP_ALLOWED_ORIGINS, createServer: () => createReviewerServer({ github, previewOrigins: config.PREVIEW_ORIGINS }) }).listen(
  config.MCP_PORT,
  HOST,
  () => log(`Streamable HTTP listening on http://${HOST}:${config.MCP_PORT}${MCP_PATH}`),
);
