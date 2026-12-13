import { spawn } from 'node:child_process';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { describe, expect, it } from 'vitest';

const SERVER_ARGS = ['--import', 'tsx', 'src/stdio.ts'];

describe('stdio transport discipline', () => {
  it('writes nothing but JSON-RPC to stdout (logs go to stderr)', async () => {
    const child = spawn(process.execPath, SERVER_ARGS, { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()));

    // Chờ server báo sẵn sàng (qua stderr), rồi tắt.
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`timeout, stderr=${stderr}`)), 15_000);
      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString();
        if (stderr.includes('stdio transport ready')) {
          clearTimeout(timer);
          resolve();
        }
      });
    });
    await new Promise((resolve) => setTimeout(resolve, 300)); // bắt cả log ghi ngay sau "ready"
    child.kill();

    expect(stderr).toContain('[mcp-audit-server] stdio transport ready');
    expect(stdout).toBe(''); // chưa có request nào -> stdout phải hoàn toàn trống
  }, 20_000);

  it('serves tools/list to a real stdio client', async () => {
    const transport = new StdioClientTransport({ command: process.execPath, args: SERVER_ARGS, stderr: 'pipe' });
    const client = new Client({ name: 'stdio-test', version: '1.0.0' });
    await client.connect(transport);
    const { tools } = await client.listTools();
    await client.close();
    expect(tools.map((t) => t.name).sort()).toEqual(['audit_wcag_buttons', 'check_env_leaks']);
  }, 20_000);
});