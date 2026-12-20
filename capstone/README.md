# S3T Pulse — Verified Civic & Media Hub

Mini project Lab 6 (UIT S3T, MSc. Trần Vĩnh Khiêm, Slide 40–44) — Nguyễn Ngọc Thiên Tú, MSSV 24521911.
Gộp kiến thức Lab 1 → Lab 6 vào một nền tảng full-stack có 2 track và hệ 2 agent.

- **Live:** https://s3t-pulse.vercel.app (web, Vercel) · API qua cùng origin: https://s3t-pulse.vercel.app/api/health (Vercel rewrite → Railway)
- **CI/CD:** [S3T Pulse CI/CD](https://github.com/ninitu123456/lab06/actions/workflows/s3t-pulse.yml)
- **Kế hoạch & WBS:** mục "MINI PROJECT" trong [TASK_DECOMPOSITION.md](../TASK_DECOMPOSITION.md) · **Bằng chứng:** [docs/evidence/capstone-s3t-pulse](../docs/evidence/capstone-s3t-pulse/README.md) · **AI audit:** [AI_FAILURE_AUDIT.md](../AI_FAILURE_AUDIT.md) (Entry #65–#73)

> Toàn bộ hồ sơ, trận đấu, câu lạc bộ và người hâm mộ là **dữ liệu mẫu hư cấu, trung lập**. Không có thông tin cá nhân thật.

## Tính năng

| Track | Module | Trang |
|---|---|---|
| A — #JusticeForHimassTanVuu | Hồ sơ bằng chứng: CRUD, chỉ tác giả được sửa/xoá, lọc không dấu, form state machine, ảnh bằng chứng qua Cloudinary signed upload | `/dossiers`, `/dossier/:id` |
| A | Reels Handcam 60fps + HUD telemetry FPS/độ giật vẽ trên canvas, đồng bộ `requestVideoFrameCallback` | `/reels` |
| A | Petition: 1 chữ ký / tài khoản (unique index), `$inc` nguyên tử, số chữ ký real-time qua change stream → Pusher | `/petition` |
| B — Man Dan FC | Chuỗi thua, khoảng cách với đội áp chót / vùng an toàn, bảng xếp hạng, phản ứng CĐV (logic từ HW3) | `/tracker` |
| Agent 1 | WebMCP: 5 tool cho agent trong trình duyệt, tool ghi phải qua dialog xin phép; `/llms.txt` | `/agent` |
| Agent 2 | MCP Server v2 + ToolLoopAgent QA: 3 tool audit + `applyPatch` cần người duyệt | `packages/mcp-audit` |

## Kiến trúc 4 lớp (Slide 42)

```
Trình duyệt ──► Vercel (React 19 SPA, CSP chặt)
   │  /api/*  ──rewrite──► Railway (Express 5 + Mongoose 8) ──► MongoDB Atlas (replica set, Singapore)
   │                              │  change stream (petitions) ──► Pusher ──► trình duyệt (WebSocket)
   │  ảnh/video ──signed direct upload (chữ ký từ API, ttl 3600s)──► Cloudinary
   │  ID token ◄── Firebase Auth (Email/Password); API verifyIdToken bằng projectId, 401 nếu thiếu/sai
   └─ WebMCP (document.modelContext) ── tool ghi ──► dialog xin phép (requestUserInteraction / isTrusted)
Dev: MCP Server v2 (stdio) ◄── ToolLoopAgent (isStepCount(15), toolApproval: applyPatch)
```

| Lớp | Công nghệ | Thư mục |
|---|---|---|
| Frontend | React 19 `createRoot`, React Router v7 (data mode, route lazy), TS strict (0 `any`), Zod cho mọi response/payload real-time/form, Split Context + `useReducer`, native `<dialog>`, design token sáng/tối, container query | `apps/web` |
| Backend & Media API | Express 5 async (lỗi tự tới error handler), Firebase Admin Bearer guard (401), Cloudinary signed upload + magic bytes 2 lớp, Pusher an toàn (lỗi chỉ log) | `apps/api` |
| Data | MongoDB 8 / Mongoose 8: Dossier, Petition, Signature (unique `petitionId+uid`), Reel; index `createdAt`, `authorUid` | Atlas, DB `s3t_pulse` |
| Dual-Agent | WebMCP + consent + `/llms.txt`; MCP Server v2 (`@modelcontextprotocol/server`) + ToolLoopAgent (`ai` v7) | `apps/web/src/webmcp`, `packages/mcp-audit` |

## Ma trận 6 lab → module (Slide 41)

| Lab | Kiến thức | Thể hiện trong S3T Pulse | Commit |
|---|---|---|---|
| Lab 1 | HTML5 ngữ nghĩa, Grid/Flex, WCAG AA | Landmark, skip link, target ≥ 44px, drawer `@container` (Esc trả focus), Reflow 320px | `074015e`, `17d6eaf` |
| Lab 2 | ES6+, DOM, async/await | Magic bytes đọc 16 byte đầu file, đọc metadata video trước khi upload, XHR có tiến độ | `72035f4`, `d86af6f` |
| Lab 3 | Hooks, vòng đời, token CSS | Token sáng/tối, `useApiResource` + `AbortController`, view lọc dẫn xuất, `usePrefersReducedMotion` | `074015e`, `0b35495` |
| Lab 4 | React Router v7, form, REST | `/dossier/:id`, form state machine, CRUD Express 5 + Mongoose 8, chỉ tác giả sửa | `ed0313d` |
| Lab 5 | Split Context, Reels 60fps, Change Streams, WebMCP | Store Split Context, Reels + HUD, petition `$inc` + change stream, WebMCP | `0b35495`, `d86af6f`, `72f4f10`, `b5c4bd5` |
| Lab 6 | TS strict, signed media, MCP v2, CI | Cloudinary signer, Man Dan FC tracker, MCP QA agent, GitHub Actions + Lighthouse + Sentry + deploy | `72035f4`, `4c11b91`, `beec9f0`, `65b9dbb` |

## Cấu trúc (Slide 43)

```
capstone/
├── AGENTS.md            luật cho agent trong capstone
├── apps/web/            React 19 + WebMCP (dev :5175, preview :4175)
├── apps/api/            Express 5 + Mongoose 8 (127.0.0.1:5100; Railway: 0.0.0.0:$PORT)
├── packages/mcp-audit/  MCP Server v2 + ToolLoopAgent QA
└── tests/e2e/           Playwright accessibility & flow suite
```

## Chạy ở máy

Yêu cầu: Node ≥ 24.12 (Firebase SDK), MongoDB có replica set (Atlas M0 hoặc `mongod --replSet`).

| Bước | Thư mục | Lệnh |
|---|---|---|
| 1. API | `capstone/apps/api` | `npm install` → copy `.env.example` thành `.env`, điền giá trị → `npm run dev` |
| 2. Web | `capstone/apps/web` | `npm install` → copy `.env.example` thành `.env` (chỉ biến `VITE_*` public) → `npm run dev` → http://localhost:5175 |
| 3. Kiểm tra | từng package | `npm run typecheck` · `npm run lint` · `npm test` (web thêm `npm run build`, `npx lhci autorun`) |
| 4. E2E | `capstone/tests/e2e` | `npm install` → `npx playwright install chromium` → `npm test` (tự build web, API mock, không cần secret) |
| 5. QA agent (tuỳ chọn) | `capstone/packages/mcp-audit` | `.env` có `GOOGLE_GENERATIVE_AI_API_KEY` → `npm run qa` |

## Quality gates (Slide 44)

| Cổng | Kết quả |
|---|---|
| TypeScript strict + ESLint (no `any`) | 0 lỗi ở web, api, mcp-audit (job `quality`) |
| Vitest | web 127 test / 18 file; api (supertest, in-memory repo) và mcp-audit 17 test — chạy trong job `quality` |
| Playwright + axe | 31 test: 7 trang × 0 vi phạm WCAG 2.2 AA ở **cả theme sáng và tối**, Reflow 320px, bàn phím, dialog xin phép WebMCP |
| Lighthouse CI | ≥ 95 ở Performance, Accessibility, Best Practices, SEO (`/`, `/tracker`, `/agent`, median 3 lần) |
| Deploy theo bước | quality → e2e + lighthouse → deploy web → smoke (`/`, `/llms.txt`, `/api/health` qua rewrite) |
| Sentry | Fail-safe init, `ErrorBoundary`, lỗi route, `reactErrorHandler`, Web Vitals; source map ẩn, xoá sau khi upload; không thu thập dữ liệu cá nhân |

## Rubric 4 × 25 điểm (Slide 44)

| Scorecard | Bằng chứng trong repo |
|---|---|
| 1. Frontend, TS strict & a11y | `apps/web/src/main.tsx` (`createRoot`), `types/contracts.ts` (Zod), `tests/e2e/specs/a11y.e2e.ts`, `apps/web/lighthouserc.json` |
| 2. Signed media & API | `apps/api/src/lib/cloudinary.ts`, `routes/media.ts` (magic bytes), `middleware/auth.ts` (401), `routes/*` (Express 5 async + Zod); `audit_api_guards` PASSED |
| 3. Dual agent | `apps/web/src/webmcp/*` (consent, `isTrusted`), `public/llms.txt`, `packages/mcp-audit/src/agent/qaAgent.ts` (`isStepCount(15)`, `toolApproval`), `AGENTS.md` |
| 4. CI/CD, Sentry, audit | `.github/workflows/s3t-pulse.yml`, `apps/web/src/lib/sentry.ts`, `AI_FAILURE_AUDIT.md` Entry #65–#73 |

## An toàn (−20 điểm nếu vi phạm)

- Không commit secret: `.env` bị gitignore; secret server chỉ ở Railway Variables và GitHub Secrets; client chỉ có `VITE_*` public.
- Không có `gridfs-stream`, `multer`, URL Heroku, `ReactDOM.render`, MCP v1, `maxSteps` — `audit_forbidden_patterns` quét `apps/` mỗi lần CI chạy test của mcp-audit.
- Không có thao tác ghi nào của agent mà không qua kiểm tra: route ghi đều có `authGuard` + Zod; tool WebMCP ghi cần người dùng bấm; `applyPatch` cần duyệt và không ra ngoài `capstone/apps`.

## Giới hạn đã biết

- WebMCP mới chạy trên Chrome có bật origin trial/flag; trang `/agent` có sân thử để dùng tool khi trình duyệt chưa hỗ trợ.
- Bundle chính vẫn lớn hơn 500 kB (Firebase SDK); Lighthouse desktop vẫn ≥ 95.
- Railway bật "Wait for CI": commit đẩy lên lúc CI đỏ bị **bỏ qua**; chạy lại CI bằng *Re-run* không deploy lại API — cần push mới hoặc *Deploy Latest Commit*.
- Telemetry Reels mẫu là dữ liệu giả lập tất định khi không có file `.json`.