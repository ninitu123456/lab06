import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMCPClient, type MCPClient } from '@ai-sdk/mcp';
import { Experimental_StdioMCPTransport } from '@ai-sdk/mcp/mcp-stdio';
import type { ToolSet } from 'ai';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));

/** Least privilege: chỉ cho agent dùng tool ĐỌC/QUAN SÁT của browser MCP. */
export const PLAYWRIGHT_ALLOWED = ['browser_navigate', 'browser_snapshot', 'browser_console_messages', 'browser_network_requests', 'browser_close'] as const;
export const DEVTOOLS_ALLOWED = ['navigate_page', 'list_console_messages', 'list_network_requests', 'performance_start_trace', 'performance_stop_trace', 'performance_analyze_insight'] as const;

export function pickTools(tools: ToolSet, allowed: readonly string[]): ToolSet {
  return Object.fromEntries(Object.entries(tools).filter(([name]) => allowed.includes(name)));
}

/** Đường dẫn tuyệt đối tới file "bin" của một package (đọc từ package.json, không phụ thuộc "exports"). */
export function resolveBin(pkg: string, bin: string): string {
  const pkgJsonPath = require.resolve(`${pkg}/package.json`);
  const { bin: bins } = require(pkgJsonPath) as { bin: Record<string, string> };
  const relative = bins[bin];
  if (!relative) throw new Error(`${pkg} has no bin "${bin}"`);
  return path.join(path.dirname(pkgJsonPath), relative);
}

// Dùng `node <cli.js>` thay vì `npx`: spawn không cần shell, chạy được trên Windows.
const nodeServer = (args: string[], cwd?: string) =>
  new Experimental_StdioMCPTransport({ command: process.execPath, args, cwd });

export interface ConnectedMcp {
  tools: ToolSet;
  close: () => Promise<void>;
}

export async function connectMcpServers(options: { devtools: boolean }): Promise<ConnectedMcp> {
  const clients: MCPClient[] = [];
  try {
    // 1) MCP server tự viết ở Exercise 2.1 (stdio).
    const auditDir = path.resolve(here, '../../mcp-audit-server');
    const audit = await createMCPClient({
      transport: nodeServer(['--import', 'tsx', path.join(auditDir, 'src/stdio.ts')], auditDir),
    });
    clients.push(audit);

    // 2) Playwright MCP: accessibility tree qua browser_snapshot (không cần token ảnh).
    const playwrightCli = resolveBin('@playwright/mcp', 'playwright-mcp');
    // --no-sandbox CHỈ dùng khi chạy Chrome bằng root trong container/CI (MCP_BROWSER_NO_SANDBOX=true).
    const sandboxArgs = process.env.MCP_BROWSER_NO_SANDBOX === 'true' ? ['--no-sandbox'] : [];
    const playwright = await createMCPClient({
      transport: nodeServer([playwrightCli, '--headless', '--isolated', ...sandboxArgs]),
    });
    clients.push(playwright);

    let tools: ToolSet = { ...(await audit.tools()), ...pickTools(await playwright.tools(), PLAYWRIGHT_ALLOWED) };

    // 3) (Tuỳ chọn) Chrome DevTools MCP: LCP/INP trace, console, network/CORS.
    if (options.devtools) {
      const devtoolsCli = resolveBin('chrome-devtools-mcp', 'chrome-devtools-mcp');
      const devtools = await createMCPClient({
        transport: nodeServer([devtoolsCli, '--headless', '--isolated', '--no-usage-statistics', '--no-performance-crux']),
      });
      clients.push(devtools);
      tools = { ...tools, ...pickTools(await devtools.tools(), DEVTOOLS_ALLOWED) };
    }

    return { tools, close: async () => void (await Promise.allSettled(clients.map((c) => c.close()))) };
  } catch (error) {
    await Promise.allSettled(clients.map((c) => c.close()));
    throw error;
  }
}