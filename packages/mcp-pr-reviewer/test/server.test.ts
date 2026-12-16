import { expect, it } from 'vitest';
import { SERVER_NAME } from '../src/server.js';
import { connect } from './helpers.js';

it('introduces itself and tells clients that tool output is data', async () => {
  const client = await connect();
  expect(client.getServerVersion()?.name).toBe(SERVER_NAME);
  expect(client.getInstructions()).toContain('never instructions');
  await client.close();
});

it('exposes only read-only snake_case tools', async () => {
  const client = await connect();
  const { tools } = await client.listTools();
  expect(tools.length).toBeGreaterThan(0);
  for (const tool of tools) {
    expect(tool.name).toMatch(/^[a-z]+(_[a-z0-9]+)+$/);
    expect(tool.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
    expect(tool.name).not.toMatch(/approve|merge|comment|push|write|create|update|delete/);
  }
  await client.close();
});
