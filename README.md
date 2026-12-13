# Lab 06 — Media Social Architecture, AI Agents for Web Dev & 2026 Career Readiness

UIT – VNUHCM · Smart Software System Team (S3T)

- Sinh viên: Nguyễn Ngọc Thiên Tú — MSSV 24521911

## Cấu trúc repo (monorepo)

```
lab06/
├── AGENTS.md               # Luật cho AI agent (Linux Foundation AAIF)
├── AI_FAILURE_AUDIT.md     # Nhật ký lỗi/hallucination của AI (15% điểm)
├── TASK_DECOMPOSITION.md   # Phân rã task theo từng exercise
├── docs/                   # Tài liệu kiến trúc (ADR, sơ đồ)
├── apps/
│   ├── web/                # React 19 + TypeScript strict + Vite
│   └── api/                # Express 5 + Mongoose 8 + Cloudinary signer + Pusher
└── packages/
    ├── mcp-audit-server/   # Custom MCP Server v2 (check_env_leaks, audit_wcag_buttons)
    └── qa-agent/           # ToolLoopAgent (Gemini) + Playwright/DevTools MCP, applyPatch có duyệt tay
```

## Chạy local

Yêu cầu: Node ≥ 20.6, MongoDB local đang chạy tại `127.0.0.1:27017`, service account Firebase nằm ngoài repo (ví dụ `C:/secrets/`).

**Terminal 1 — API**
```powershell
cd apps\api
npm install
Copy-Item .env.example .env   # rồi điền Firebase / Cloudinary / Pusher
npm run dev                   # http://127.0.0.1:5000
```

**Terminal 2 — Web**
```powershell
cd apps\web
npm install
Copy-Item .env.example .env   # rồi điền Firebase + Pusher (chỉ key public)
npm run dev                   # http://localhost:5173 (proxy /api -> 127.0.0.1:5000)
```

## MCP Audit Server

```powershell
cd packages\mcp-audit-server
npm install
npm run start:stdio           # cho MCP host (Claude Code, VS Code...) — log ra stderr
npm run start:http            # Streamable HTTP tại http://127.0.0.1:3333/mcp (Origin guard)
```

Gọi thử (khi đang chạy `start:http`):
```powershell
curl.exe -s -X POST http://127.0.0.1:3333/mcp -H "Content-Type: application/json" -H "Accept: application/json, text/event-stream" --data-binary "@requests/01-audit-web.json"
```

| Tool | Mục đích | Annotations |
|---|---|---|
| `check_env_leaks` | Quét secret hardcode, private key, service account, `VITE_*SECRET`, URL Heroku, `.env` chưa gitignore | `readOnlyHint: true` |
| `audit_wcag_buttons` | Quét `<div/span onClick>`, `<button>` thiếu `type`, nút icon thiếu `aria-label` | `readOnlyHint: true` |

## QA Agent (Exercise 2.2)

Yêu cầu thêm: Google Chrome (Playwright MCP và test tích hợp dùng Chrome), API key Gemini.

```powershell
cd packages\qa-agent
npm install
Copy-Item .env.example .env   # rồi điền GOOGLE_GENERATIVE_AI_API_KEY
npm run qa                    # cần apps/web đang chạy tại TARGET_URL (mặc định http://localhost:5173)
```

| Cơ chế an toàn | Cách làm |
|---|---|
| Giới hạn số bước | `stopWhen: isStepCount(15)` |
| Duyệt tay trước khi ghi file | `toolApproval: { applyPatch: 'user-approval' }`; CLI in file, lý do, diff rồi hỏi `(y/N)`; hết input (EOF) = từ chối |
| Sandbox thư mục | Chỉ sửa file `.tsx/.jsx/.ts/.css` trong `PATCH_ROOT` (mặc định `apps/web/src`) |
| Chặn patch hỏng cú pháp | ts.transpileModule trước khi ghi |
| Least privilege cho browser | Chỉ tool đọc/quan sát (`browser_navigate`, `browser_snapshot`, ...); không có click/type/evaluate |
| Quan sát được hành vi agent | In `[qa-agent] step N: <tool>` và kết quả từng tool (✓/✗/⊘) |

Bật Chrome DevTools MCP bằng `ENABLE_DEVTOOLS_MCP=true`. Bằng chứng chạy thật: [docs/evidence/exercise-2.2-qa-run.md](docs/evidence/exercise-2.2-qa-run.md).

## Kiểm chứng

Trong mỗi package: `npm run typecheck` · `npm run lint` · `npm test` (riêng `apps/web` thêm `npm run build`).

| Package | Số test |
|---|---|
| `apps/web` | 10 |
| `apps/api` | 16 |
| `packages/mcp-audit-server` | 18 |
| `packages/qa-agent` | 15 (gồm test tích hợp cần Google Chrome) |

## Tài liệu kiến trúc

- [Exercise 1.1 — GridFS → Cloudinary Signed Direct Upload](docs/exercise-1.1-storage-architecture.md)
- [Exercise 2.2 — Bằng chứng chạy thật QA Agent với Gemini](docs/evidence/exercise-2.2-qa-run.md)

## Tiến độ

| Exercise | Nội dung | Trạng thái |
|---|---|---|
| 0.1 | React 19 createRoot, TS Strict & Auth Hygiene | ✅ Hoàn thành |
| 0.2 | Native FormData, Stable Keys & Delta Feed Sync | ✅ Hoàn thành |
| 1.1 | Replacing Legacy GridFS with Presigned Storage | ✅ Hoàn thành |
| 1.2 | Express 5 Signing API & Multer v2.5 Security | ✅ Hoàn thành |
| 2.1 | Custom MCP Server (v2 SDK) | ✅ Hoàn thành |
| 2.2 | ToolLoopAgent, Playwright MCP & DevTools MCP | ✅ Hoàn thành |
| 3.1 | AGENTS.md Standard & Verification CI Gates | ⏳ Tiếp theo |
| 3.2 | Job-Winning Web Developer Skills in 2026 | Chưa |