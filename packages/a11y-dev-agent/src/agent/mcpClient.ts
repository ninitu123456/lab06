import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMCPClient } from '@ai-sdk/mcp';
import { Experimental_StdioMCPTransport } from '@ai-sdk/mcp/mcp-stdio';
import type { ToolSet } from 'ai';

const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** Biến hệ thống cần để Node/Chromium chạy được (Windows + Linux). */
const SYSTEM_ENV = ['PATH', 'Path', 'SystemRoot', 'SYSTEMROOT', 'TEMP', 'TMP', 'HOME', 'USERPROFILE', 'LOCALAPPDATA', 'APPDATA', 'PLAYWRIGHT_BROWSERS_PATH'];
/** Cấu hình riêng của audit_wcag_route. */
const A11Y_ENV = ['A11Y_BROWSER_CHANNEL', 'A11Y_BROWSER_NO_SANDBOX', 'A11Y_ALLOWED_HOSTS'];

/**
 * Least privilege: tiến trình MCP con chỉ nhận đúng các biến cần thiết.
 * KHÔNG truyền GOOGLE_GENERATIVE_AI_API_KEY hay secret nào khác xuống server.
 */
export function childEnv(repoRootAbs: string, source: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const env: Record<string, string> = { A11Y_REPO_ROOT: repoRootAbs };
  for (const key of [...SYSTEM_ENV, ...A11Y_ENV]) {
    const value = source[key];
    if (value) env[key] = value;
  }
  return env;
}

export interface ConnectedServer {
  tools: ToolSet;
  close: () => Promise<void>;
}

/** Khởi động MCP server của chính package (stdio) và lấy 3 tool của nó. */
export async function connectA11yServer(repoRootAbs: string): Promise<ConnectedServer> {
  const client = await createMCPClient({
    transport: new Experimental_StdioMCPTransport({
      // `node --import tsx src/stdio.ts` thay vì npx: không cần shell, chạy được trên Windows.
      command: process.execPath,
      args: ['--import', 'tsx', path.join(packageDir, 'src', 'stdio.ts')],
      cwd: packageDir,
      env: childEnv(repoRootAbs),
    }),
  });

  try {
    return { tools: await client.tools(), close: () => client.close() };
  } catch (error) {
    await client.close();
    throw error;
  }
}