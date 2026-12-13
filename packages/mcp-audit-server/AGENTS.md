# AGENTS.md — packages/mcp-audit-server (ưu tiên hơn AGENTS.md gốc trong thư mục này)

## Commands
- `npm run start:stdio` · `npm run start:http` (http://127.0.0.1:3333/mcp)
- `npm run scan -- --secrets <dir> --wcag <dir>` — cổng CI, thoát mã 1 khi có phát hiện
- `npm run typecheck` · `npm run lint` · `npm test`

## Local rules
- Chỉ dùng `@modelcontextprotocol/server` v2 + `zod/v4`. Đăng ký tool bằng `server.registerTool(name, { title, description, inputSchema, outputSchema, annotations }, handler)`.
- Tool trả `structuredContent` khớp `outputSchema`; lỗi dự kiến trả `{ isError: true, content: [...] }`, KHÔNG throw làm sập process.
- stdout là kênh JSON-RPC: chỉ log qua `log()` (stderr). ESLint `no-console` chặn mọi `console.*` khác.
- Scanner là hàm thuần trong `src/scanners/` — sửa scanner phải thêm test trong `test/scanners.test.ts`.
- Kết quả quét phải che giá trị secret (`excerpt` dùng `****`).
- Tool hiện tại đều `readOnlyHint: true`; tool ghi file mới phải có `readOnlyHint: false` và được gate ở phía agent.