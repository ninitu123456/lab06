import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import type { GitHubReader } from '../src/lib/github.js';
import { createReviewerServer, type ReviewerDeps } from '../src/server.js';

/** Cho HTTP server nghe ở một cổng trống, trả về địa chỉ và hàm đóng. */
export async function listen(server: Server): Promise<{ url: string; close: () => Promise<void> }> {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}

/** Reader không được phép gọi: dùng cho test không liên quan tới GitHub. */
export const noGitHub: GitHubReader = {
  getPullRequest: async () => Promise.reject(new Error('unexpected GitHub call')),
  listChangedFiles: async () => Promise.reject(new Error('unexpected GitHub call')),
};

/** Nối một MCP client thật vào server trong bộ nhớ. */
export async function connect(deps: Partial<ReviewerDeps> = {}): Promise<Client> {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '1.0.0' });
  await Promise.all([createReviewerServer({ github: noGitHub, previewOrigins: ['http://127.0.0.1:4173'], ...deps }).connect(serverSide), client.connect(clientSide)]);
  return client;
}
