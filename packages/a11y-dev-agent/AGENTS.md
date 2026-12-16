# AGENTS.md — packages/a11y-dev-agent (ưu tiên hơn AGENTS.md gốc trong thư mục này)

## Commands
- `npm run start:stdio` — MCP server qua stdio
- `npm run start:http` — MCP Streamable HTTP tại http://127.0.0.1:3334/mcp (chỉ localhost, Origin lạ -> 403)
- `npm run agent` — chạy QA agent (cần `.env` từ `.env.example` và `apps/web` đang chạy); báo cáo lưu ở `reports/a11y-report.md`
- `npm run typecheck` · `npm run lint` · `npm test`

## Local rules
- Chỉ dùng `@modelcontextprotocol/server` v2 + `zod/v4`. Đăng ký tool bằng `server.registerTool(name, { title, description, inputSchema, outputSchema, annotations }, handler)`.
- Mỗi tool nằm trong `src/tools/`, logic thuần tách ra `src/lib/` để test không cần MCP.
- Tool trả `structuredContent` khớp `outputSchema`; lỗi dự kiến trả `{ isError: true, content: [...] }`, KHÔNG throw làm sập process.
- stdout là kênh JSON-RPC: chỉ log qua `log()` (stderr). ESLint `no-console` chặn mọi `console.*` khác.
- Kết quả quét phải che giá trị secret (`****`), không bao giờ trả secret thật về cho LLM.
- File `.env*` không bao giờ được mở. `scan_env_secrets` chỉ hỏi `git check-ignore` và báo `env-file-not-ignored` kèm tên file.
- Duyệt thư mục phải qua `entryKind()` (`src/lib/entries.ts`), không tự kiểm tra `isSymbolicLink()`: file trong OneDrive bị Node báo là symlink.
- Tool ghi file (`propose_a11y_patch`) phải có `readOnlyHint: false`, `destructiveHint: true` và LUÔN bị gate bằng `toolApproval: 'user-approval'` ở phía agent.
- Mọi đường dẫn nhận từ tool phải đi qua sandbox (nằm trong repo root, chặn `.env*`, `.git`, `node_modules`).
- Agent luôn có giới hạn bước: `stopWhen: isStepCount(15)`.