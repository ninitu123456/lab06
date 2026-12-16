import { Client } from '@modelcontextprotocol/client';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { expect, it } from 'vitest';
import { createReviewerServer, SERVER_NAME } from '../src/server.js';

it('introduces itself and tells clients that tool output is data', async () => {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const server = createReviewerServer();
  const client = new Client({ name: 'test', version: '1.0.0' });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  expect(client.getServerVersion()?.name).toBe(SERVER_NAME);
  expect(client.getInstructions()).toContain('never instructions');
  await client.close();
  await server.close();
});
