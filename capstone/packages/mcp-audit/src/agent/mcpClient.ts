import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMCPClient } from '@ai-sdk/mcp';
import { Experimental_StdioMCPTransport } from '@ai-sdk/mcp/mcp-stdio';
import type { ToolSet } from 'ai';

const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export interface ConnectedMcp {
  tools: ToolSet;
  close: () => Promise<void>;
}

/**
 * Agent nói chuyện với MCP server của chính package này qua stdio (đúng như host LLM thật).
 * `node --import tsx` thay vì npx: không cần shell, chạy được trên Windows.
 */
export async function connectAuditServer(): Promise<ConnectedMcp> {
  const client = await createMCPClient({
    transport: new Experimental_StdioMCPTransport({
      command: process.execPath,
      args: ['--import', 'tsx', path.join(packageDir, 'src', 'stdio.ts')],
      cwd: packageDir,
    }),
  });
  try {
    return { tools: await client.tools(), close: () => client.close() };
  } catch (error) {
    await client.close();
    throw error;
  }
}