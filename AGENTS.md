# AGENTS.md — Linux Foundation AAIF Standard Configuration

> Luật bắt buộc cho mọi AI coding agent (Copilot, Claude, Codex, Gemini CLI, Cursor...)
> khi làm việc trong repo này. File AGENTS.md ở thư mục con (nếu có) được ưu tiên hơn file gốc.

## Approved Technology Stack
- Frontend: React 19 (`createRoot`), TypeScript strict mode, Zod v4, Vite
- Auth: Firebase Modular SDK (v10+) — chỉ import theo hàm từ `firebase/app`, `firebase/auth`
- Backend: Express 5, Mongoose 8, Cloudflare R2 / AWS S3 Presigner hoặc Cloudinary Signed Upload
- Agent: `@modelcontextprotocol/server` (MCP v2), ToolLoopAgent có `stopWhen` + `toolApproval`

## Setup
- Mỗi app nằm trong `apps/<name>`; chạy `npm install` trong thư mục app đó.
- Copy `.env.example` thành `.env` và tự điền giá trị. Không bao giờ commit `.env`.

## Mandatory Verification Pipeline
1. `npm run typecheck` (tsc --noEmit) — 0 errors
2. `npm run lint` — 0 errors
3. `npm run test` (Vitest) — khi đã có test
4. `npx playwright test` — khi đã có E2E

## Strictly Forbidden Patterns
- DO NOT import `gridfs-stream` hoặc `multer-gridfs-storage`
- DO NOT gọi legacy `ReactDOM.render` hoặc `ReactDOM.hydrate`
- DO NOT dùng Firebase v8 namespaced / `firebase/compat`
- DO NOT import package Node `form-data` vào code browser
- DO NOT dùng `<center>`, `<div onClick>` làm nút bấm, hoặc `<input>` không có `<label>`
- DO NOT commit plaintext secrets, private keys, hoặc URL `*.herokuapp.com`
- DO NOT dùng MCP v1 `server.tool()` / `SSEServerTransport`
- DO NOT tạo agent loop không có `stopWhen` hoặc mutating tool không có `toolApproval`

## PR / Commit Guidelines
- Atomic commits theo Conventional Commits: `feat(web): ...`, `fix(api): ...`, `docs: ...`
- Tối đa 5 commit cho mỗi exercise.
- Mọi lỗi AI gặp phải phải được ghi vào `AI_FAILURE_AUDIT.md`.