# AGENTS.md — Linux Foundation AAIF Standard Configuration

> Luật bắt buộc cho mọi AI coding agent (Copilot, Claude, Codex, Gemini CLI, Cursor...)
> khi làm việc trong repo này. File AGENTS.md ở thư mục con (nếu có) được ưu tiên hơn file gốc.

## Approved Technology Stack
- Frontend: React 19 (`createRoot`), TypeScript strict mode, Zod v4, Vite, ESLint, Vitest
- Auth: Firebase Modular SDK (v10+) — chỉ import theo hàm từ `firebase/app`, `firebase/auth`
- Real-time: `pusher-js` (client, chỉ dùng key public) — delta merge theo `_id`, bắt buộc teardown
- Media: Cloudinary Signed Direct Upload (client upload thẳng, server chỉ ký)
- Backend: Express 5, Mongoose 8, Cloudinary SDK (chỉ dùng để ký)
- Agent: `@modelcontextprotocol/server` (MCP v2), ToolLoopAgent có `stopWhen` + `toolApproval`

## Setup
- Mỗi app nằm trong `apps/<name>`; chạy `npm install` trong thư mục app đó.
- Copy `.env.example` thành `.env` và tự điền giá trị. Không bao giờ commit `.env`.
- Không đặt repo trong thư mục đồng bộ cloud (OneDrive/Dropbox) — `node_modules` sẽ bị hỏng.

## Mandatory Verification Pipeline
1. `npm run typecheck` (tsc --noEmit) — 0 errors
2. `npm run lint` (ESLint) — 0 errors
3. `npm test` (Vitest) — 100% pass
4. `npm run build` — thành công
5. `npx playwright test` — khi đã có E2E

## Media Upload Rules
- Binary KHÔNG BAO GIỜ đi qua Express: client xin chữ ký → upload thẳng Cloudinary → gửi JSON `{ caption, mediaUrl }`.
- Chỉ ký các tham số cố định (`folder`, `timestamp`, `allowed_formats`); MIME ∈ jpeg/png/webp, size ≤ 5MB, kiểm tra cả client lẫn server.
- `CLOUDINARY_API_SECRET` chỉ nằm trong `apps/api/.env`; cấm mọi biến `VITE_CLOUDINARY_*` chứa secret.

## Strictly Forbidden Patterns
- DO NOT import `gridfs-stream` hoặc `multer-gridfs-storage`; DO NOT lưu binary vào MongoDB
- DO NOT gọi legacy `ReactDOM.render` hoặc `ReactDOM.hydrate`
- DO NOT dùng Firebase v8 namespaced / `firebase/compat`
- DO NOT import package Node `form-data` vào code browser; DO NOT tự set `Content-Type` multipart
- DO NOT dùng `key={index}` khi render danh sách có `_id`
- DO NOT dùng `<center>`, `<div onClick>` làm nút bấm, hoặc `<input>` không có `<label>`
- DO NOT commit plaintext secrets, private keys, hoặc URL `*.herokuapp.com`
- DO NOT mock `fetch` mà thiếu `ok`/`status`; luôn test nhánh 401/500
- DO NOT dùng MCP v1 `server.tool()` / `SSEServerTransport`
- DO NOT tạo agent loop không có `stopWhen` hoặc mutating tool không có `toolApproval`

## PR / Commit Guidelines
- Atomic commits theo Conventional Commits: `feat(web): ...`, `fix(api): ...`, `docs: ...`
- Tối đa 3 commit cho mỗi exercise (Exercise 0.1 và 0.2 làm theo luật cũ 5 commit).
- Mọi lỗi AI gặp phải phải được ghi vào `AI_FAILURE_AUDIT.md`.