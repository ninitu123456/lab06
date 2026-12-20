# AGENTS.md — Linux Foundation AAIF Standard Configuration

> Hợp đồng bắt buộc cho MỌI AI coding agent (GitHub Copilot, Claude Code, Codex, Gemini CLI, Cursor, Windsurf...)
> làm việc trong repo này. **Phân cấp:** file `AGENTS.md` nằm gần file đang sửa nhất được ưu tiên
> (`apps/*/AGENTS.md`, `packages/*/AGENTS.md` > file gốc này). Không có file con nào được nới lỏng mục "Boundaries".

## 1. Project Overview
Monorepo Lab 6 (UIT – S3T): mạng xã hội bằng chứng #JusticeForHimassTanVuu + công cụ AI cho web developer.

| Thư mục | Vai trò | Stack |
|---|---|---|
| `apps/web` | Frontend | React 19 (`createRoot`), TypeScript strict, Zod v4, Vite, Vitest, Playwright + axe |
| `apps/api` | Backend | Express 5, Mongoose 8 (MongoDB: posts, stories), Prisma 7 (PostgreSQL: users, roles, audit log), Redis (rate limit), Firebase Admin, Cloudinary signer, Pusher, Multer ≥ 2.3 |
| `packages/mcp-audit-server` | MCP server cho dev | `@modelcontextprotocol/server` v2, `zod/v4`, stdio + Streamable HTTP |
| `packages/qa-agent` | Agent QA | AI SDK `ToolLoopAgent`, Gemini, Playwright MCP, Chrome DevTools MCP |
| `packages/a11y-dev-agent` | MCP server 3 tool + agent QA (HW2) | MCP v2, TypeScript AST, Playwright + axe, AI SDK `ToolLoopAgent`, Gemini |
| `packages/mcp-pr-reviewer` | MCP server HTTP review PR (Bonus A3) | MCP v2 Streamable HTTP, Playwright + axe, Chrome DevTools Protocol, `@google/genai` |
| `packages/image-signature` | Nhận biết ảnh từ byte đầu file (Bonus A4) | TypeScript thuần, dùng chung bởi `apps/web` và `apps/api` |
| `apps/mandan-tracker` | Man Dan FC tracker (HW3) | React 19, Zod, Sentry, Lighthouse CI, Vercel |

## 2. Setup
- Node ≥ 24.12 (CI dùng Node 24 / npm 11 — lockfile sinh bằng npm 11, npm 10 đọc sai optional peer, xem AI_FAILURE_AUDIT #26). Mỗi package cài riêng: `cd <package> && npm ci`.
- Copy `.env.example` → `.env` và tự điền. **Agent không bao giờ đọc, in hay sửa `.env`.**
- Không đặt repo trong thư mục đồng bộ cloud (OneDrive/Dropbox) — `node_modules` sẽ hỏng.

## 3. Build & Test Commands (Mandatory Verification Pipeline)
Chạy trong thư mục package đang sửa; **tất cả phải pass trước khi đề xuất commit/PR**:
1. `npm run typecheck` — `tsc --noEmit`, 0 lỗi
2. `npm run lint` — ESLint, 0 lỗi
3. `npm test` — Vitest, 100% pass
4. `apps/web`: `npm run build` và `npm run test:e2e` (Playwright + axe WCAG 2.2 AA)
5. Trước khi commit: `npm --prefix packages/mcp-audit-server run scan -- --secrets ../.. --wcag ../../apps/web/src` → `PASS`

Homework có thêm lệnh riêng:
- `packages/a11y-dev-agent`: `npx playwright install chromium` trước lần `npm test` đầu tiên; `npm run start:stdio` · `npm run start:http` · `npm run agent` (cần `.env` và một trang web đang chạy).
- `apps/mandan-tracker`: `npm run build`, `npm run test:e2e`, `npm run lighthouse` (cả 4 hạng mục ≥ 0.95). CI/CD riêng: `.github/workflows/mandan-tracker.yml`.

Bonus có thêm lệnh riêng:
- `apps/api` (A2): `npm run db:up` (Docker) rồi `npm run test:integration` khi sửa repository, migration, change stream hoặc rate limit. CI có job `integration` tương ứng.
- `apps/web` (A4): `npm run lighthouse` khi đổi màu, theme hoặc thêm thư viện. E2E đã gồm axe ở cả hai theme, touch target, bàn phím và INP.

CI (`.github/workflows/ci.yml`) chạy lại đúng các bước trên; PR chỉ được merge khi mọi job xanh.

## 4. Code Style
- TypeScript `strict`, không dùng `any`; dữ liệu từ mạng/LLM/env là `unknown` → parse bằng Zod trước khi dùng.
- React: function component, hook thuần; không `setState` đồng bộ trong `useEffect`; key danh sách = `_id`.
- Accessibility: tương tác bằng `<button type="button">`, toggle có `aria-pressed`, input có `<label htmlFor={useId()}>`.
- Express 5: handler `async`, không try/catch thủ công — lỗi đi về error middleware.
- Comment giải thích *vì sao*, viết tiếng Việt được.

## 5. Testing Instructions
- Bug-first: sửa bug nào phải có test tái hiện bug đó (test phải FAIL khi gỡ bản sửa).
- Mock `fetch` bằng `Response` thật (có `ok`/`status`), luôn có case 401/500.
- E2E đặt tên `*.e2e.ts`; cô lập mạng bằng fixture `auto` (mock API, chặn CDN/Pusher).
- Secret giả trong test phải được ghép chuỗi lúc chạy, ghi vào thư mục tạm (`mkdtemp`).

## 6. Security
- Secret chỉ nằm ở `.env` của server (`apps/api`, `packages/qa-agent`) hoặc ngoài repo (`C:/secrets/`). Biến `VITE_*` chỉ chứa giá trị public.
- Binary KHÔNG BAO GIỜ đi qua Express: xin chữ ký → upload thẳng Cloudinary → gửi JSON `{ caption, mediaUrl }`.
- Không tin đuôi file hay MIME do client khai báo: nhận dạng ảnh bằng `packages/image-signature`. API kiểm tra lại với Cloudinary trước khi lưu bài hoặc story.
- Server/MCP HTTP chỉ bind `127.0.0.1`; MCP HTTP kiểm tra Host/Origin (403).
- Agent loop phải có `stopWhen: isStepCount(n)`; tool ghi/sửa phải có `toolApproval: 'user-approval'`.
- `packages/a11y-dev-agent`: `propose_a11y_patch` là tool duy nhất được ghi file. `scan_env_secrets` chỉ báo TÊN file `.env*` chưa được gitignore, không bao giờ mở file. Key Gemini không được truyền xuống tiến trình MCP con.
- `apps/api`: `moderation_audit_log` chỉ ghi thêm. Không gỡ trigger, không sửa migration đã push; đổi schema bằng migration mới.
- `packages/mcp-pr-reviewer`: bot review chỉ đọc. `GEMINI_API_KEY` chỉ là GitHub secret, chỉ job `review` nhận; bot không được approve, merge hay push.
- `apps/mandan-tracker`: `SENTRY_AUTH_TOKEN` và `VERCEL_TOKEN` chỉ là GitHub secret; thêm domain gọi mạng mới phải cập nhật CSP trong `vercel.json`.

## 7. Boundaries — Strictly Forbidden
- DO NOT import `gridfs-stream` / `multer-gridfs-storage`; DO NOT lưu binary vào MongoDB
- DO NOT gọi `ReactDOM.render` / `ReactDOM.hydrate`; DO NOT dùng Firebase v8 / `firebase/compat`
- DO NOT import package Node `form-data` vào browser; DO NOT tự set `Content-Type` multipart
- DO NOT dùng `<center>`, `<div onClick>` làm nút, `<input>` không `<label>`, `key={index}`
- DO NOT dùng MCP v1 (`@modelcontextprotocol/sdk`, `server.tool()`, `SSEServerTransport`); DO NOT `console.log` trong MCP stdio server
- DO NOT tạo agent loop không có `stopWhen` hoặc tool mutating không có `toolApproval`
- DO NOT commit `.env`, private key, service-account JSON, API secret hay URL `*.herokuapp.com`
- DO NOT chạy `npm audit fix --force` hay nâng major version (ví dụ Mongoose 8 → 9) khi chưa có quyết định ghi trong TASK_DECOMPOSITION
- DO NOT `git push --force` / viết lại lịch sử đã push

## 8. PR & Commit Guidelines
- Conventional Commits: `feat(web): ...`, `fix(api): ...`, `docs(plan): ...`, `chore(ci): ...`
- Exercise: tối đa 3 commit (0.1–0.2 theo luật cũ 5 commit; 3.2 dùng 2 commit). Homework: đúng 10 commit mỗi bài. Bonus A1–A4: cũng 10 commit mỗi bài, tài liệu ở `docs/bonus/`. Luôn: commit 1 = `TASK_DECOMPOSITION`, commit cuối = kiểm chứng thật + bằng chứng + `AI_FAILURE_AUDIT`.
- Mọi lỗi/hallucination của AI phải được ghi vào `AI_FAILURE_AUDIT.md` (4 phần: prompt, output sai, root cause, bản sửa đã kiểm chứng + hash commit).
- PR mô tả: thay đổi gì, vì sao, đã chạy lệnh kiểm chứng nào, ảnh chụp nếu đổi UI.

## Mini project S3T Pulse (`capstone/`)
- Có AGENTS.md riêng tại `capstone/AGENTS.md` (ưu tiên trong thư mục đó). Kế hoạch 15 commit: mục "MINI PROJECT" trong `TASK_DECOMPOSITION.md`.
- Tổng quan, cách chạy, rubric: `capstone/README.md`. Live: https://s3t-pulse.vercel.app. CI: `.github/workflows/s3t-pulse.yml`.
- Trước khi commit trong `capstone/`: chạy đủ `npm run typecheck`, `npm run lint`, `npm test` của package đã sửa (không chỉ `npm test` — xem AI audit #68, #69).