import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { toParameters } from './schema.js';

const PROTOCOL_VERSION = '2026-07-28';
/** measure_web_vitals mở trình duyệt 3 lần nên cần thời gian dài hơn mặc định. */
const TOOL_TIMEOUT_MS = 120_000;

export interface ToolDeclaration {
  type: 'function';
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface ToolOutcome {
  text: string;
  isError: boolean;
  structured?: unknown;
}

export interface Toolbox {
  declarations: ToolDeclaration[];
  call: (name: string, args: Record<string, unknown>) => Promise<ToolOutcome>;
  close: () => Promise<void>;
}

export interface ToolboxOptions {
  url: string;
  /** Phải nằm trong MCP_ALLOWED_ORIGINS của server. */
  origin: string;
}

/** Kết nối tới MCP server bằng Streamable HTTP và đổi danh sách tool của nó sang khai báo function của Gemini. */
export async function connectToolbox({ url, origin }: ToolboxOptions): Promise<Toolbox> {
  const client = new Client(
    { name: 'mcp-pr-reviewer-agent', version: '1.0.0' },
    { versionNegotiation: { mode: { pin: PROTOCOL_VERSION } } },
  );
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { Origin: origin } } }));

  const { tools } = await client.listTools();
  // Cùng tool, cùng tham số thì dùng lại kết quả: số đo trong bảng và số đo model thấy luôn là một.
  const results = new Map<string, Promise<ToolOutcome>>();

  return {
    declarations: tools.map(({ name, description, inputSchema }) => ({
      type: 'function',
      name,
      description: description ?? '',
      parameters: toParameters(inputSchema),
    })),
    call(name, args) {
      const key = `${name} ${JSON.stringify(args)}`;
      const known = results.get(key);
      if (known) return known;
      const outcome = client.callTool({ name, arguments: args }, { timeout: TOOL_TIMEOUT_MS }).then(
        (result): ToolOutcome => ({
          text: result.content.flatMap((part) => (part.type === 'text' ? [part.text] : [])).join('\n'),
          isError: result.isError === true,
          structured: result.structuredContent,
        }),
        // Tool không tồn tại hoặc tham số sai: model cần đọc được lỗi để sửa.
        (error: unknown): ToolOutcome => ({ text: error instanceof Error ? error.message : String(error), isError: true }),
      );
      results.set(key, outcome);
      return outcome;
    },
    close: () => client.close(),
  };
}
