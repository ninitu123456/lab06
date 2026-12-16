import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it, vi } from 'vitest';

const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Chạy server THẬT qua stdio: mỗi dòng stdout phải là JSON-RPC, log chỉ được ra stderr.
it('keeps stdout pure JSON-RPC, even when a tool fails', async () => {
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/stdio.ts'], { cwd: packageDir });
  let stdout = '';
  let stderr = '';
  const send = (message: object) => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);

  try {
    await new Promise<void>((resolve, reject) => {
      child.on('error', reject);
      child.on('exit', () => reject(new Error(`server exited early: ${stderr}`)));
      child.stderr.on('data', (chunk) => (stderr += String(chunk)));
      child.stdout.on('data', (chunk) => {
        stdout += String(chunk);
        if (stdout.includes('"id":3')) resolve();
      });
      send({
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'stdio-test', version: '1.0.0' } },
      });
      send({ method: 'notifications/initialized' });
      send({ id: 2, method: 'tools/list' });
      send({ id: 3, method: 'tools/call', params: { name: 'scan_env_secrets', arguments: { dir: '../../..' } } });
    });
    // stdout và stderr là hai pipe riêng: response có thể tới trước dòng log của chính nó.
    await vi.waitFor(() => expect(stderr).toContain('scan_env_secrets failed'), { timeout: 5_000 });
  } finally {
    child.removeAllListeners('exit');
    child.kill();
  }

  const messages = stdout.trim().split('\n').map((line) => JSON.parse(line) as { jsonrpc: string; id?: number });
  expect(messages.every((message) => message.jsonrpc === '2.0')).toBe(true);
  expect(messages.map((message) => message.id).sort()).toEqual([1, 2, 3]);
  expect(stderr).toContain('[a11y-dev-agent] stdio transport ready');
}, 30_000);
