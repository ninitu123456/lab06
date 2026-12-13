# Lab 06 — Media Social Architecture, AI Agents for Web Dev & 2026 Career Readiness

[![CI Quality Gates](https://github.com/ninitu123456/lab06/actions/workflows/ci.yml/badge.svg)](https://github.com/ninitu123456/lab06/actions/workflows/ci.yml)

UIT – VNUHCM · Smart Software System Team (S3T)

- Sinh viên: Nguyễn Ngọc Thiên Tú — MSSV 24521911

## Cấu trúc repo (monorepo)

```
lab06/
├── .github/workflows/ci.yml # CI Quality Gates (quality ×4, e2e, governance)
├── AGENTS.md               # Luật cho AI agent (Linux Foundation AAIF), mỗi package có AGENTS.md riêng
├── AI_FAILURE_AUDIT.md     # Nhật ký lỗi/hallucination của AI (15% điểm)
├── TASK_DECOMPOSITION.md   # Phân rã task theo từng exercise
├── docs/                   # Tài liệu kiến trúc (ADR, sơ đồ) + docs/evidence/
├── apps/
│   ├── web/                # React 19 + TypeScript strict + Vite
│   │   └── e2e/            # Playwright E2E + axe WCAG 2.2 AA (*.e2e.ts)
│   └── api/                # Express 5 + Mongoose 8 + Cloudinary signer + Pusher
└── packages/
    ├── mcp-audit-server/   # Custom MCP Server v2 (check_env_leaks, audit_wcag_buttons)
    └── qa-agent/           # ToolLoopAgent (Gemini) + Playwright/DevTools MCP, applyPatch có duyệt tay
```

## Chạy local

Yêu cầu: Node ≥ 24.12 (npm 11), MongoDB local đang chạy tại `127.0.0.1:27017`, service account Firebase nằm ngoài repo (ví dụ `C:/secrets/`).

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

E2E và cổng quét (chạy từ gốc repo):
```powershell
npm --prefix apps/web run test:e2e    # Playwright + axe, 5 test (lần đầu: npx playwright install chromium)
npm --prefix packages/mcp-audit-server run scan -- --secrets ../.. --wcag ../../apps/web/src   # PASS = exit 0
```

## CI

`.github/workflows/ci.yml` (Node 24, `permissions: contents: read`, không dùng secret) chạy trên mỗi push vào `main` và mỗi PR:

| Job | Kiểm tra |
|---|---|
| `quality` (matrix 4 package) | `npm ci` → `tsc --noEmit` → ESLint → Vitest; `apps/web` thêm `npm run build` |
| `e2e` | Playwright + axe-core WCAG 2.2 A/AA trên `apps/web` (mạng được mock hoàn toàn) |
| `governance` | Đủ file AGENTS.md, không track `.env`, cấm pattern legacy, quét secret + WCAG bằng `mcp-audit-server scan` |

Nhánh `main` có ruleset: bắt buộc PR, 6 status check xanh, cấm force-push và xoá nhánh. Bằng chứng CI chặn PR lỗi: [docs/evidence/exercise-3.1-ci.md](docs/evidence/exercise-3.1-ci.md).

## Tài liệu kiến trúc

- [Exercise 1.1 — GridFS → Cloudinary Signed Direct Upload](docs/exercise-1.1-storage-architecture.md)
- [Exercise 2.2 — Bằng chứng chạy thật QA Agent với Gemini](docs/evidence/exercise-2.2-qa-run.md)
- [Exercise 3.1 — Bằng chứng CI Quality Gates (main, PR demo bị chặn, ruleset)](docs/evidence/exercise-3.1-ci.md)

## Tiến độ

| Exercise | Nội dung | Trạng thái |
|---|---|---|
| 0.1 | React 19 createRoot, TS Strict & Auth Hygiene | ✅ Hoàn thành |
| 0.2 | Native FormData, Stable Keys & Delta Feed Sync | ✅ Hoàn thành |
| 1.1 | Replacing Legacy GridFS with Presigned Storage | ✅ Hoàn thành |
| 1.2 | Express 5 Signing API & Multer v2.5 Security | ✅ Hoàn thành |
| 2.1 | Custom MCP Server (v2 SDK) | ✅ Hoàn thành |
| 2.2 | ToolLoopAgent, Playwright MCP & DevTools MCP | ✅ Hoàn thành |
| 3.1 | AGENTS.md Standard & Verification CI Gates | ✅ Hoàn thành |
| 3.2 | Job-Winning Web Developer Skills in 2026 | ⏳ Tiếp theo |