# TASK_DECOMPOSITION.md — Lab 6

Phân rã từng exercise thành task nhỏ **trước khi viết code**; mỗi nhóm task ứng với một atomic commit.

## Tổng quan

| # | Exercise | Thư mục chính | Trạng thái |
|---|---|---|---|
| 0.1 | React 19 createRoot, TS Strict & Auth Hygiene | `apps/web` | ✅ Hoàn thành (5 commit) |
| 0.2 | Native FormData, Stable Keys & Delta Feed Sync | `apps/web` | ✅ Hoàn thành (5 commit) |
| 1.1 | Replacing Legacy GridFS with Presigned Storage | `docs/`, `apps/web` | ✅ Hoàn thành (3 commit) |
| 1.2 | Express 5 Signing API & Multer v2.5 Security | `apps/api` | ✅ Hoàn thành (3 commit) |
| 2.1 | Custom MCP Server (v2 SDK) | `packages/mcp-audit-server` | ✅ Hoàn thành (3 commit) |
| 2.2 | ToolLoopAgent, Playwright MCP & DevTools MCP | `packages/qa-agent` | ✅ Hoàn thành (3 commit) |
| 3.1 | AGENTS.md Standard & Verification CI Gates | `AGENTS.md`, `.github/workflows` | ✅ Hoàn thành (4 commit — commit thứ 4 `dafd769` chỉ ghi link run CI xanh) |
| 3.2 | Job-Winning Web Developer Skills in 2026 | `docs/` | ✅ Hoàn thành (2 commit) |

---

## Exercise 0.1 — React 19 createRoot, TS Strict & Auth Hygiene ✅

**Mục tiêu:** Sửa legacy p.5 & p.18 — bỏ `ReactDOM.render`, chặn network storm do auth re-subscribe theo phím gõ, sửa lỗi WCAG, nâng lên Firebase Modular SDK.

| Commit | Task | Yêu cầu của thầy được đáp ứng | File chính |
|---|---|---|---|
| 1 | Khung repo + governance docs | Governance contract, `.env` gitignored | `AGENTS.md`, `AI_FAILURE_AUDIT.md`, `TASK_DECOMPOSITION.md`, `.gitignore` |
| 2 | Scaffold Vite + React 19 + TS strict + ESLint; `createRoot` có guard; script `typecheck` | Purge ReactDOM.render, Strict Type Safety | `apps/web/src/main.tsx`, `tsconfig.app.json` |
| 3 | Env `VITE_*` validate bằng Zod; Firebase Modular SDK; Zod schema SignIn/SignUp | Secret Isolation, Modernize Auth SDK, Zod runtime schema | `src/lib/env.ts`, `src/lib/firebase.ts`, `src/types/auth.ts`, `.env.example` |
| 4 | `useAuth` subscribe 1 lần + cleanup; `AuthDialog` (`<dialog>`, `useId`, `onSubmit`); `App` không `<center>` | Kill Keystroke Auth Storms, Semantic Accessible Modals, Standardized Form Handling, bỏ HTML4 | `src/hooks/useAuth.ts`, `src/components/AuthDialog.tsx`, `src/App.tsx` |
| 5 | Kiểm chứng + AI_FAILURE_AUDIT entry #1, #2 | Verification discipline | `AI_FAILURE_AUDIT.md`, `TASK_DECOMPOSITION.md`, `README.md` |

**Legacy → Modern:**

| Legacy (Lab 6 cũ) | Modern (đã làm) |
|---|---|
| `ReactDOM.render(<App/>, root)` (p.18) | `createRoot(container).render(<StrictMode><App/></StrictMode>)` + guard `if (!container) throw` |
| `useEffect(() => { auth.onAuthStateChanged(...) }, [user, username])` (p.5) | `useEffect(() => onAuthStateChanged(auth, cb), [])` → subscribe 1 lần, trả về unsubscribe |
| `firebase.auth()` (v8 namespaced) | `getAuth(app)`, `signInWithEmailAndPassword(auth, ...)` (Modular, tree-shakeable) |
| `<center>`, `<Input>` không label, `<Button onClick>` | `<main>` + CSS flex, `<label htmlFor={useId()}>`, native `<form onSubmit>` trong `<dialog>` |
| Config hardcode trong code | `VITE_*` trong `.env` (gitignored) + validate bằng Zod |

**Tiêu chí hoàn thành:**
- [x] `npm run typecheck` 0 lỗi
- [x] `npm run lint` (ESLint) 0 lỗi
- [x] `npm run build` thành công
- [x] Không còn `ReactDOM.render`, `<center>`, `firebase/compat`, `form-data` trong `src/`
- [x] `onAuthStateChanged` chỉ đăng ký 1 lần (deps `[]`) và có unsubscribe
- [x] Gõ phím trong form không phát sinh request mạng
- [x] Mọi `<input>` có `<label htmlFor>` liên kết qua `useId()`
- [x] `.env` không bị commit; có `.env.example`
- [x] Bundle `dist/` không chứa secret

---

## Exercise 0.2 — Native FormData, Stable Keys & Delta Feed Sync ✅

**Mục tiêu:** Sửa legacy p.23, p.27 & p.29 — bỏ package Node `form-data` trong browser, lỗi `postDat`, thiếu `key`, refetch cả feed, `<div onClick>`, và listener Pusher không được dọn.

| Commit | Task | Yêu cầu của thầy được đáp ứng | File chính |
|---|---|---|---|
| 1 | Env `VITE_PUSHER_*` (Zod), `PostSchema` contract, proxy `/api` | Zero dead Heroku URLs, Zod runtime boundary | `src/lib/env.ts`, `src/types/post.ts`, `vite.config.ts`, `.env.example` |
| 2 | `mergePost`/`mergePosts` + Vitest (case trùng `_id`); `useSocialFeed`: load 1 lần + Pusher delta + teardown | Delta-State Synchronization, Clean Resource Teardown | `src/lib/feed.ts`, `src/lib/feed.test.ts`, `src/hooks/useSocialFeed.ts` |
| 3 | `PostCard` dùng `<button aria-pressed aria-label>`; `PostStream` dùng `key={post._id}`, trạng thái qua `aria-live` | React Reconciliation (stable key), Anti-pattern removal | `src/components/PostCard.tsx`, `src/components/PostStream.tsx`, `src/App.css` |
| 4 | `PostComposer` dùng native `FormData`, không set `Content-Type`, validate Zod; nối vào `App` | Native Web Platform APIs, loại bỏ Node `form-data` + typo `postDat` | `src/components/PostComposer.tsx`, `src/App.tsx` |
| 5 | Kiểm chứng + AI_FAILURE_AUDIT entry #3, #4 | Verification discipline | `AI_FAILURE_AUDIT.md`, `TASK_DECOMPOSITION.md`, `README.md` |

**Legacy → Modern:**

| Legacy (Lab 6 cũ) | Modern (đã làm) |
|---|---|
| `import FormData from 'form-data'` + header multipart tự ghép (p.27) | `new FormData(form)` của trình duyệt, không set `Content-Type` |
| `postDat` (ReferenceError, p.27) | Biến có kiểu rõ ràng, TS strict chặn tham chiếu chưa khai báo |
| `posts.map(post => <Post ... />)` thiếu key (p.23) | `<li key={post._id}>` |
| Event Pusher → `axios.get('/posts')` toàn bộ (p.29) | `setPosts(prev => mergePost(prev, doc))` dedupe `_id` |
| Không cleanup Pusher | `channel.unbind_all()` + `pusher.unsubscribe()` + `pusher.disconnect()` |
| `<div className="post__option" onClick>` | `<button type="button" aria-pressed aria-label>` |
| `console.log` trong JSX ternary | Trạng thái hiển thị qua `<p aria-live="polite">` |
| URL `*.herokuapp.com` hardcode | Relative `/api/...` + Vite dev proxy |

**Tiêu chí hoàn thành:**
- [x] `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` đều pass
- [x] Không còn `form-data`, `postDat`, `key={index}`, `herokuapp`, `Content-Type` multipart tự set trong `src/`
- [x] Không có `console.log` hoặc `<div onClick>` trong `src/components`
- [x] Event Pusher trùng `_id` chỉ hiển thị 1 card; không refetch `/api/v2/posts`
- [x] Payload sai schema bị Zod loại bỏ
- [x] Reload nhiều lần không làm tăng số connection Pusher

---

## Exercise 1.1 — Replacing Legacy GridFS with Presigned Storage ✅

**Mục tiêu:** Loại bỏ GridFS; thiết kế và hiện thực phía client của kiến trúc direct upload 3 bước lên Cloudinary (Signed Upload).

| Commit | Task | Yêu cầu của thầy được đáp ứng | File chính |
|---|---|---|---|
| 1 | Tài liệu kiến trúc: vì sao GridFS thất bại, sơ đồ tuần tự 3 bước, mô hình bảo mật, ADR-001 chọn Cloudinary, tóm tắt defense 60 giây | Why GridFS fails at scale, 2026 Direct-Upload Architecture | `docs/exercise-1.1-storage-architecture.md` |
| 2 | Hợp đồng Zod 3 bước; `requestUploadSignature`, `uploadToCloudinary` (XHR + tiến độ + `AbortSignal`); Vitest 6 case; `PostComposer` chạy 3 bước + `<progress>` + nút Huỷ | (1) Pre-Signed Request, (2) Direct Binary Transport, (3) Lightweight Metadata Persistence | `src/types/media.ts`, `src/lib/mediaUpload.ts`, `src/lib/mediaUpload.test.ts`, `src/components/PostComposer.tsx`, `src/App.css` |
| 3 | Kiểm chứng + AI_FAILURE_AUDIT entry #5, #6 + cập nhật AGENTS.md | Verification discipline, governance | `AI_FAILURE_AUDIT.md`, `AGENTS.md`, `TASK_DECOMPOSITION.md`, `README.md` |

**Legacy → Modern:**

| Legacy (Lab 6 cũ) | Modern (đã làm) |
|---|---|
| `gridfs-stream` + `multer-gridfs-storage`, binary nằm trong `fs.chunks` | Binary lưu trên Cloudinary (object storage + CDN) |
| File đi qua RAM của Express | Browser upload thẳng lên Cloudinary bằng chữ ký ngắn hạn |
| Route Express stream ảnh từ DB | `secure_url` từ CDN, cache ở edge |
| Không giới hạn loại/kích thước file | Zod: MIME ∈ jpeg/png/webp, ≤ 5MB + `allowed_formats` trong chữ ký |
| Không có tiến độ upload | `<progress>` theo `xhr.upload.onprogress`, huỷ được qua `AbortController` |

**Tiêu chí hoàn thành:**
- [x] `npm run typecheck`, `npm run lint`, `npm test` (10/10), `npm run build` đều pass
- [x] Không có `gridfs`, `herokuapp`, `CLOUDINARY_API_SECRET`, `VITE_CLOUDINARY` trong `src/` và `dist/`
- [x] Request ký chỉ chứa `{ mimeType, size }`, có `Authorization: Bearer`
- [x] Test chứng minh lỗi 401 / payload sai schema / MIME bị cấm đều bị chặn
- [x] FormData gửi Cloudinary không chứa `api_secret`
- [x] Chạy end-to-end với server thật → đã kiểm chứng ở Exercise 1.2

---

## Exercise 1.2 — Express 5 Signing API & Multer v2.5 Security ✅

**Mục tiêu:** Dựng `apps/api` (Express 5 + Mongoose 8 + TypeScript strict) phục vụ bước 1 và bước 3 của kiến trúc direct upload; chặn upload tuỳ ý, DoS và các lỗi legacy của Mongoose.

### Phân rã task (WBS)

| ID | Task | Yêu cầu slide (Slide 11, 12, 25, 30) | File | Kiểm chứng | KQ |
|---|---|---|---|---|---|
| T1 | Validate env server bằng Zod; secret chỉ ở `apps/api/.env`, service account ngoài repo | Zero Bundle Leaks, Secret isolation | `src/env.ts`, `.env.example` | Server không khởi động nếu thiếu biến; `git ls-files` không có `.env` | ✅ |
| T2 | Mongoose 8 `Post` schema + `timestamps` + 2 index; `connect(uri)` không flag cũ, không callback | Robust Schema Definition, Eliminate Legacy Patterns | `src/models/Post.ts`, `src/server.ts` | Compass thấy `createdAt_-1`, `authorUid_1_createdAt_-1` | ✅ |
| T3 | Firebase Admin Bearer guard → 401 | Authorization Protection | `src/middleware/auth.ts`, `src/lib/firebaseAdmin.ts` | Test 401 ×4; curl không token → 401 | ✅ |
| T4 | `POST /api/v2/media/sign`: Zod 400; ký `{ folder, timestamp, allowed_formats }`; không trả secret | Secure Signing Endpoint, Short-Lived Scoping, Rejection of Oversized Payloads | `src/routes/media.ts`, `src/lib/cloudinary.ts`, `src/lib/schemas.ts` | Test 400/400/200; response không chứa secret | ✅ |
| T5 | `POST /api/v2/media/avatar`: Multer 2.5 memory, `fileSize` 5MB, `fileFilter` đồng bộ, magic bytes | Multer Vulnerability Patching, Ingestion Hardening, Challenge A | `src/routes/media.ts`, `src/lib/magicBytes.ts` | `.exe` giả `.jpg` → 400; > 5MB → `LIMIT_FILE_SIZE` | ✅ |
| T6 | `GET/POST /api/v2/posts` (JSON, `lean()`, `mediaUrl` thuộc folder Cloudinary); trigger Pusher | State Persistence, Delta real-time | `src/routes/posts.ts`, `src/lib/pusher.ts` | E2E: card hiện ở tab 2 không reload | ✅ |
| T7 | Express 5 native async error → error middleware (Zod/Multer 400, còn lại 500) | Native Async Error Handling | `src/middleware/errorHandler.ts`, `src/app.ts` | Các test 400 đến từ lỗi throw trong async handler | ✅ |
| T8 | Bind `127.0.0.1:5000`; `express.json({ limit: '10kb' })`; Vite proxy → `127.0.0.1` | Local binding, chặn payload lớn | `src/server.ts`, `apps/web/vite.config.ts` | `/api/health` → `{"ok":true}` | ✅ |
| T9 | Vitest + Supertest qua `createApp(deps)` | Bug-reproduction tests | `test/*.test.ts`, `vitest.config.ts` | `npm test` 16/16 | ✅ |
| T10 | E2E: đăng nhập → đăng ảnh → Cloudinary → MongoDB → Pusher | Code Contract Compliance (Slide 24–25, 30) | — | Kịch bản 11 bước ở commit 3 | ✅ |

### Kế hoạch commit (3)

| Commit | Task | Nội dung |
|---|---|---|
| 1 | — | Bản phân rã (kế hoạch trước khi code) |
| 2 | T1–T9 | Toàn bộ code `apps/api` + test + sửa proxy `apps/web` |
| 3 | T10 | Kiểm chứng E2E, AI_FAILURE_AUDIT entry #7–#9, đánh dấu ✅ |

### Rủi ro & quyết định

| Rủi ro | Quyết định |
|---|---|
| `npm audit` báo **critical** ở MongoDB driver 6.x (Mongoose 8 phụ thuộc `mongodb ~6.20`); bản vá chỉ có ở driver 7.x / Mongoose 9 | Giữ **Mongoose 8** theo rubric; chỉ dùng `mongodb://127.0.0.1` (không SRV, không OIDC); API bind `127.0.0.1`; không `audit fix --force`; lên Mongoose 9 khi deploy thật (AI_FAILURE_AUDIT #7) |
| MongoDB local standalone → không có Change Streams | Trigger Pusher ngay sau `Post.create()` |
| Windows: `localhost` có thể phân giải thành `::1` | Vite proxy trỏ `http://127.0.0.1:5000` (AI_FAILURE_AUDIT #8) |
| `connect()` treo 30 giây khi MongoDB tắt | `serverSelectionTimeoutMS: 5000` (AI_FAILURE_AUDIT #9) |
| `displayName` có thể chưa nằm trong ID token ngay sau đăng ký | Server lấy `username` từ `adminAuth.getUser(uid).displayName` |

**Tiêu chí hoàn thành:**
- [x] `npm run typecheck`, `npm run lint`, `npm test` (16/16) pass ở `apps/api`; `apps/web` vẫn pass (10/10)
- [x] Thiếu/sai Bearer token → 401
- [x] MIME sai hoặc > 5MB → 400 (cả `/sign` và `/avatar`)
- [x] File thực thi giả dạng `.jpg` bị magic bytes chặn → 400
- [x] Response `/sign` không chứa API secret; không có secret nào trong git
- [x] MongoDB có 2 index; không có `useNewUrlParser` / `useUnifiedTopology` / callback
- [x] E2E: ảnh lên Cloudinary, URL vào MongoDB, card hiện real-time ở tab khác

---

## Exercise 2.1 — Custom MCP Server (v2 SDK) ✅

**Mục tiêu:** Chuyển từ Lab 5 (WebMCP — web app được agent dùng) sang Lab 6: tự xây **MCP server làm công cụ cho AI agent hỗ trợ web developer**, theo MCP Spec 2026-07-28 với `@modelcontextprotocol/server` v2 + `zod/v4`.

### Phân rã task (WBS)

| ID | Task | Yêu cầu slide (Slide 13, 17, 26) | File | Kiểm chứng | KQ |
|---|---|---|---|---|---|
| T1 | `packages/mcp-audit-server`: ESM, TS strict, chỉ `@modelcontextprotocol/server` v2 + `zod/v4` | SDK Modernization | `package.json`, `tsconfig.json` | `npm ls @modelcontextprotocol/sdk` → `(empty)` | ✅ |
| T2 | Logger chỉ ghi stderr; ESLint `no-console` (chỉ cho `console.error`) | Standard I/O (stdio) Discipline | `src/log.ts`, `eslint.config.js` | `npm run lint` 0 lỗi | ✅ |
| T3 | Scanner `envLeaks` (7 loại, che giá trị, `git check-ignore`) + `wcagButtons` (3 loại, bỏ comment, hỗ trợ arrow function trong thuộc tính) | Sprint 3 tool specs | `src/scanners/*.ts` | Vitest 11 case | ✅ |
| T4 | `registerTool('check_env_leaks', { title, description, inputSchema, outputSchema, annotations })` + `structuredContent` + `isError` | Strict Tool Registration, Error Frame Protocol | `src/tools/checkEnvLeaks.ts` | Test qua MCP Client thật | ✅ |
| T5 | `registerTool('audit_wcag_buttons', ...)`, `readOnlyHint: true` | Strict Tool Registration | `src/tools/auditWcagButtons.ts` | Test qua MCP Client thật | ✅ |
| T6 | Entry stdio (`StdioServerTransport`) | stdio transport | `src/stdio.ts`, `src/server.ts` | Test spawn: `stdout === ''`, log nằm ở stderr | ✅ |
| T7 | Entry Streamable HTTP: `127.0.0.1:3333`, Host + Origin guard → 403, stateless | Streamable HTTP Security | `src/http.ts` | curl Origin lạ → 403, localhost → 200 | ✅ |
| T8 | Test giao thức qua `InMemoryTransport` | Intentional Defect Detection | `test/*.test.ts` | `npm test` 18/18 | ✅ |
| T9 | Kiểm chứng repo thật + lỗi cài có chủ đích | Protocol Verification Criteria | `requests/*.json` | Repo sạch; lỗi cài → 3 vi phạm + 1 secret; thư mục sai → `isError` | ✅ |

### Kế hoạch commit (3)

| Commit | Task | Nội dung |
|---|---|---|
| 1 | — | Bản phân rã |
| 2 | T1–T8 | Toàn bộ `packages/mcp-audit-server` + test |
| 3 | T9 | Kiểm chứng; **sửa bug regex arrow function** phát hiện khi cài lỗi (AI_FAILURE_AUDIT #13); `requests/*.json` demo; AI_FAILURE_AUDIT #10–#13; đánh dấu ✅ |

### Rủi ro & quyết định

| Rủi ro | Quyết định |
|---|---|
| AI hay sinh API MCP v1 (`server.tool()`, `SSEServerTransport`, `@modelcontextprotocol/sdk`) | Chỉ import `@modelcontextprotocol/server`; AGENTS.md cấm; test kiểm tra `outputSchema` |
| `console.log` làm hỏng frame JSON-RPC | ESLint `no-console` + test đọc trực tiếp stdout process con (AI_FAILURE_AUDIT #10) |
| Scanner regex báo nhầm / bỏ sót (không phải AST) | Bỏ comment (#11), hỗ trợ `{...}` lồng nhau trong thuộc tính (#13); nâng lên AST + Playwright ở Homework 2 |
| Test chứa secret giả bị chính scanner / GitHub bắt | Ghép chuỗi lúc chạy + `mkdtemp` + bỏ qua `*.test.*` (#12) |
| HTTP transport bị trang web độc hại gọi (DNS rebinding) | Bind loopback + Host/Origin allowlist → 403 |

**Tiêu chí hoàn thành:**
- [x] `npm run typecheck`, `npm run lint`, `npm test` (18/18) pass ở `packages/mcp-audit-server`
- [x] Không có `@modelcontextprotocol/sdk` (v1) và `server.tool(` trong repo
- [x] `tools/list` trả 2 tool, mỗi tool có `inputSchema` + `outputSchema` + `readOnlyHint`
- [x] Kết quả tool có `structuredContent`; đường dẫn sai → `isError: true`, server không sập
- [x] stdout của stdio server không có gì ngoài JSON-RPC; log nằm ở stderr
- [x] HTTP: Origin lạ → 403; listener chỉ ở `127.0.0.1`
- [x] Quét repo thật: sạch; lỗi cài có chủ đích bị phát hiện, excerpt đã che secret

---

## Exercise 2.2 — ToolLoopAgent, Playwright MCP & DevTools MCP ✅

**Mục tiêu:** Xây agent QA tự động (Vercel AI SDK `ToolLoopAgent` + Gemini) dùng 3 MCP server làm "tay mắt": MCP server tự viết (2.1) để quét code, **Playwright MCP** đọc accessibility tree của trang đang chạy, **Chrome DevTools MCP** (tuỳ chọn) đo LCP/INP và console/network. Agent được **giới hạn cứng số bước** và **không được tự ghi file** khi chưa có người duyệt.

### Phân rã task (WBS)

| ID | Task | Yêu cầu slide (Slide 14, 20, 27, 29 #3) | File | Cách kiểm chứng | KQ |
|---|---|---|---|---|---|
| T1 | Khởi tạo `packages/qa-agent`: `ai` (ToolLoopAgent), `@ai-sdk/google`, `@ai-sdk/mcp`, `@playwright/mcp`, `chrome-devtools-mcp`, Zod; env validate (`GOOGLE_GENERATIVE_AI_API_KEY`, `GEMINI_MODEL`, `TARGET_URL`, `PATCH_ROOT`) | Modern Gemini Integration | `package.json`, `src/env.ts`, `.env.example` | Thiếu key → báo lỗi rõ ràng | ✅ |
| T2 | MCP client nối 3 server qua stdio bằng `node <bin>` (không `npx`, chạy được trên Windows); **least privilege**: chỉ lấy tool đọc/quan sát của Playwright (`browser_navigate`, `browser_snapshot`, `browser_console_messages`, `browser_network_requests`, `browser_close`) và DevTools (`navigate_page`, `list_console_messages`, `list_network_requests`, `performance_*`) | Playwright MCP Server, Chrome DevTools MCP Server | `src/mcpClients.ts` | Test: agent **không** có `browser_click`, `browser_evaluate`, `browser_run_code_unsafe` | ✅ |
| T3 | Tool mutating `applyPatch` (search/replace chính xác 1 lần), **sandbox**: chỉ file `.tsx/.jsx/.ts/.css` trong `PATCH_ROOT`; chặn `../../apps/api/.env` + guard cú pháp bằng TypeScript compiler (AI_FAILURE_AUDIT #17) | Autonomous Self-Healing (repair patch for human review) | `src/tools/applyPatch.ts` | Test path traversal bị từ chối | ✅ |
| T4 | `new ToolLoopAgent({ model, instructions, tools, stopWhen: isStepCount(15), toolApproval: { applyPatch: 'user-approval' } })` | Bounded Agent Loop, Human-in-the-Loop Safeguards | `src/qaAgent.ts` | Test: model giả gọi tool mãi → dừng đúng 15 bước | ✅ |
| T5 | CLI `npm run qa`: chạy agent; với mỗi `tool-approval-request` hiển thị file, lý do, diff → hỏi `(y/N)`; gửi `tool-approval-response`; tối đa 5 vòng duyệt; stdin xếp hàng dòng, EOF = từ chối (#16); log tool từng bước (#18); giữ toàn bộ lịch sử qua các vòng duyệt, đường dẫn tính từ frontend src (#16, #18, #19, #20) | toolApproval gate | `src/run.ts`, `src/approvals.ts`, `src/cli.ts`, `src/transcript.ts` | Chạy thật: chọn N → file không đổi; chọn y → file đổi | ✅ |
| T6 | Test với `MockLanguageModelV4`: dừng khi chờ duyệt, ghi file chỉ khi approve, giữ nguyên khi deny, chặn ở 15 bước; **bug-first**: tháo `toolApproval` / đổi giới hạn bước thì test phải fail | Verification discipline | `test/qaAgent.test.ts`, `test/helpers.ts` | `npm test` 15/15 | ✅ |
| T7 | Test tích hợp thật: nối audit server + Playwright MCP, mở trang mẫu có `<div onclick>`, `browser_snapshot` → thấy `button "Thích"` nhưng `Share` chỉ là `generic` (không phải button) | Deterministic UI/WCAG verification via accessibility tree | `test/mcp.integration.test.ts` | `npm test` pass | ✅ |
| T8 | Chạy thật với Gemini trên app `apps/web` đang chạy: nhận báo cáo, cài 1 lỗi `<div onClick>` để agent đề xuất patch, thử từ chối rồi chấp nhận | Agentic QA loop end-to-end | — | docs/evidence/2.2-qa-agent/exercise-2.2-qa-run.md | ✅ |

### Kế hoạch commit (3)

| Commit | Task | Nội dung |
|---|---|---|
| 1 | — | Bản phân rã này |
| 2 | T1–T7 | Toàn bộ `packages/qa-agent` + test |
| 3 | fix + T8 | Sửa 5 lỗi phát hiện khi chạy thật (#16–#20), chạy thật với Gemini, AI_FAILURE_AUDIT #14–#20, đánh dấu ✅ |

### Rủi ro & quyết định

| Rủi ro | Quyết định |
|---|---|
| AI hay sinh `maxSteps` (cũ) và không có approval (Slide 29 #3) | Dùng `stopWhen: isStepCount(15)` + `toolApproval`; test bug-first chứng minh cả hai |
| Agent bị prompt injection từ nội dung trang web → gọi tool nguy hiểm | Không cấp tool click/type/evaluate/run_code; tool ghi file duy nhất bị gate bởi người; sandbox thư mục |
| `npx` không spawn được trên Windows khi không có shell | Gọi `process.execPath` + đường dẫn bin đọc từ `package.json` (AI_FAILURE_AUDIT #14) |
| Chrome từ chối chạy bằng root trong container/CI | Cờ `MCP_BROWSER_NO_SANDBOX=true` chỉ bật trong môi trường đó; máy dev giữ sandbox (AI_FAILURE_AUDIT #15) |
| Free tier Gemini giới hạn request/phút | Tối đa 15 bước × 5 vòng; model chọn qua `GEMINI_MODEL` (mặc định `gemini-3.5-flash`) |
| Key Gemini bị lộ | Chỉ nằm trong `packages/qa-agent/.env` (gitignored); `check_env_leaks` quét lại trước khi commit |
| Patch của LLM làm hỏng cú pháp | Guard TS compiler (`ts.transpileModule`) trước khi ghi (#17) |
| CLI hỏng khi chạy tự động qua pipe | Line asker xếp hàng dòng, EOF = từ chối (#16) |
| Lịch sử hội thoại mất do `response.messages` chỉ có bước cuối | Dùng `result.responseMessages`; test hồi quy 2 vòng duyệt (#19) |
| Model gửi sai đường dẫn file | Prompt nêu rõ đường dẫn tính từ frontend src; lỗi `file not found` có hướng dẫn; CLI in kết quả tool (#20) |

**Tiêu chí hoàn thành:**
- [x] `npm run typecheck`, `npm run lint`, `npm test` (15/15, gồm test tích hợp cần Google Chrome) pass ở `packages/qa-agent`
- [x] `stopWhen: isStepCount(15)` và `toolApproval: { applyPatch: 'user-approval' }` có trong code và được test chứng minh
- [x] Agent không có tool click/type/evaluate/run_code của browser
- [x] `applyPatch` từ chối file ngoài `PATCH_ROOT` và file không phải source
- [x] `applyPatch` từ chối patch làm hỏng cú pháp
- [x] Chạy thật: Gemini gọi audit tools + `browser_snapshot`, ra báo cáo tiếng Việt (`gemini-3.5-flash-lite`, docs/evidence)
- [x] Chạy thật: từ chối patch → file không đổi; chấp nhận → file đổi đúng (lần 2b; lần 2a patch sai bị guard chặn, file giữ nguyên — docs/evidence)
- [x] Không có Gemini key trong git


---

## Exercise 3.1 — AGENTS.md Standard & Verification CI Gates ✅

**Mục tiêu:** Chống "Verification Tax / Instability Tax" (DORA 2026): mọi thay đổi, dù do người hay AI viết, đều phải qua cổng kiểm chứng tự động trước khi merge, và mọi AI agent làm việc trong repo đều đọc cùng một bộ luật `AGENTS.md` (chuẩn Linux Foundation AAIF, có phân cấp theo package).

### Phân rã task (WBS)

| ID | Task | Yêu cầu slide (Slide 15, 27, 32, 33) | File dự kiến | Cách kiểm chứng | KQ |
|---|---|---|---|---|---|
| T1 | Viết lại `AGENTS.md` gốc theo cấu trúc AAIF: tổng quan, setup, lệnh build/test, code style, testing, security, boundaries (cấm), PR guidelines | Structured Project Contract | `AGENTS.md` | Đủ các mục; lệnh trong file chạy được | ✅ 8 mục; dòng Setup cập nhật Node ≥ 24.12 (#26) |
| T2 | `AGENTS.md` con cho 4 package (luật cục bộ, ưu tiên hơn file gốc) | Monorepo Scoping Hierarchy | `apps/web/AGENTS.md`, `apps/api/AGENTS.md`, `packages/*/AGENTS.md` | Mỗi package có file riêng, không mâu thuẫn file gốc | ✅ 4 file; step "Required governance files exist" xanh |
| T3 | Playwright E2E cho `apps/web`: feed render từ API mock, nút Thích/Xác minh dùng bàn phím (`aria-pressed`), dialog đăng nhập có nhãn + lỗi Zod + Esc, 0 lỗi console; cô lập mạng (mock `/api/v2/posts`, chặn CDN và Pusher) | Playwright E2E Suite | `apps/web/playwright.config.ts`, `apps/web/e2e/*.e2e.ts` | `npm run test:e2e` pass | ✅ 5 passed (cục bộ + CI) |
| T4 | axe-core quét WCAG 2.2 A/AA trên trang chủ và khi mở dialog | WCAG 2.2 AA enforcement | `apps/web/e2e/a11y.e2e.ts` | 0 vi phạm | ✅ 0 vi phạm (axe không thấy `<div onClick>`, xem rủi ro) |
| T5 | Lệnh `scan` trong `mcp-audit-server` dùng lại scanner của 2.1 làm cổng CI (secret + WCAG), thoát mã 1 khi có phát hiện | Security boundaries, dogfooding | `packages/mcp-audit-server/src/scan.ts` | Code sạch → exit 0; lỗi cài → exit 1 | ✅ sạch → `PASS` exit 0; PR #1 → `FAIL: 1 finding(s)` exit 1 |
| T6 | GitHub Actions `ci.yml`: job `quality` (matrix 4 package: `tsc --noEmit`, ESLint, Vitest; web thêm build), job `e2e` (Playwright + axe), job `governance` (scan, cấm pattern legacy, cấm `.env` bị track, đủ file governance); `permissions: contents: read`, `concurrency` | Automated GitHub Actions Quality Gates | `.github/workflows/ci.yml` | Push → tất cả job xanh | ✅ [run 49070270902](https://github.com/ninitu123456/lab06/actions/runs/49070270902) (commit `31961da`): 6/6 xanh. Run đầu [49068146268](https://github.com/ninitu123456/lab06/actions/runs/49068146268) đỏ apps/api ở `npm ci` (Node 22, #26), đã sửa sang Node 24 |
| T7 | Chứng minh cổng chặn thật: PR có lỗi cài sẵn (`<div onClick>`, lỗi type, test sai) → CI đỏ đúng job | Instability Tax prevention | — | Ảnh chụp / link run đỏ | ✅ [PR #1](https://github.com/ninitu123456/lab06/pull/1) (đã đóng, không merge), [run 49069689530](https://github.com/ninitu123456/lab06/actions/runs/49069689530): governance, quality (apps/api), quality (apps/web) đỏ đúng step |
| T8 | Bật branch protection cho `main`: bắt buộc PR + 6 status check xanh | Merging requires verifiable passing pipelines | GitHub Settings | Thử merge PR đỏ → bị chặn | ✅ [ruleset 29397797](https://github.com/ninitu123456/lab06/rules/29397797) active: PR + 6 check + cấm xoá/force-push, Admin bypass. Chưa thử merge trực tiếp vì PR #1 đóng trước khi bật ruleset |

### Kế hoạch commit (3)

| Commit | Task | Nội dung |
|---|---|---|
| 1 | — | Bản phân rã này |
| 2 | T1–T6 | AGENTS.md (gốc + 4 con), E2E + axe, lệnh scan, `ci.yml` |
| 3 | T7–T8 | Kiểm chứng trên GitHub, AI_FAILURE_AUDIT, đánh dấu ✅ |

### Rủi ro & quyết định

| Rủi ro | Quyết định |
|---|---|
| Vitest chạy nhầm file Playwright | File E2E đặt tên `*.e2e.ts`, Playwright `testMatch: '**/*.e2e.ts'` |
| E2E phụ thuộc mạng thật (API, Cloudinary, Pusher) → flaky | Fixture `auto` cô lập mạng cho MỌI test; chặn Pusher cả WebSocket lẫn HTTP fallback |
| App cần biến `VITE_*` để khởi động trong CI | Dùng giá trị giả (placeholder) trong `playwright.config.ts` và step build; không có secret thật nào trong CI |
| Test tích hợp của `qa-agent` cần Chrome và audit server | Runner `ubuntu-latest` có sẵn Chrome; cài thêm deps của `mcp-audit-server` trong job `qa-agent` |
| Workflow bị lạm quyền | `permissions: contents: read`, không dùng secret nào |
| Chrome chạy bằng root trong container | Cờ `E2E_NO_SANDBOX=true` chỉ bật khi cần (máy dev/CI giữ sandbox) |
| Vite command-lock khi dev server đang chạy | `--bypass-lock` trong `webServer.command` (#25) |
| False positive của grep CI | Chỉ bắt cú pháp dùng / URL có scheme, không bắt từ khoá trần (#24) |
| CI khác toolchain dev (Node 22/npm 10 vs Node 24/npm 11) → `npm ci` đọc lockfile khác | CI dùng Node 24, khớp máy dev và `engines` của Firebase (#26) |
| axe-core không thấy event handler → `<div onClick>` lọt qua E2E (PR #1: e2e xanh) | Giữ scanner tĩnh `audit_wcag_buttons` trong job governance làm lớp thứ hai |
| Không gặp lỗi Chrome sandbox của `qa-agent` trên `ubuntu-latest` (job xanh ở cả 2 run) | Không thêm `MCP_BROWSER_NO_SANDBOX`; giữ sandbox |

**Tiêu chí hoàn thành:**
- [x] `AGENTS.md` gốc đủ mục AAIF + 4 file `AGENTS.md` con
- [x] `apps/web`: `npm run test:e2e` pass (5 test, gồm axe 0 vi phạm)
- [x] `npm run scan` của `mcp-audit-server`: repo sạch → exit 0
- [x] GitHub Actions: 6 job xanh trên `main` ([run 49070270902](https://github.com/ninitu123456/lab06/actions/runs/49070270902), commit `31961da`)
- [x] PR có lỗi cài sẵn → CI đỏ đúng job, không merge được ([PR #1](https://github.com/ninitu123456/lab06/pull/1) đóng không merge; ruleset bắt buộc 6 check)
- [x] Branch protection bật cho `main` (ruleset 29397797)

Bằng chứng: [docs/evidence/3.1-ci-gates/exercise-3.1-ci.md](docs/evidence/3.1-ci-gates/exercise-3.1-ci.md)



---

## Exercise 3.2 — Job-Winning Web Developer Skills in 2026 ✅

**Mục tiêu:** Chứng minh bằng bằng chứng trong repo (không phải lời tự nhận) rằng đã rèn đủ 6 kỹ năng "high-verification" của Slide 16 mà AI chưa thay thế được; chỉ rõ những chỗ còn thiếu và kế hoạch lấp; chuẩn bị Live Defense 3 phase (Slide 18) và bộ câu hỏi Challenge A–D (Slide 28).

### Phân rã task (WBS)

| ID | Task | Yêu cầu slide (Slide 16, 18, 28) | File dự kiến | Cách kiểm chứng | KQ |
|---|---|---|---|---|---|
| T1 | Tóm tắt bối cảnh 2026: kỹ năng bị AI "commoditize" và bẫy "vibe coding" (số liệu ghi rõ nguồn là Slide 16) | Commoditized by AI | `docs/exercise-3.2-career-skills.md` §1 | Có trích nguồn cho mọi con số | ✅ 6 số liệu, đều ghi "theo Slide 16" |
| T2 | Ma trận bằng chứng 6 kỹ năng: mỗi kỹ năng → file / test / run CI cụ thể trong repo + tự đánh giá (Đạt / Một phần / Chưa) | 6 Job-Winning Differentiators | §2 | Mọi đường dẫn trỏ tới file có thật | ✅ 2 Đạt, 4 Một phần; mọi đường dẫn và ảnh đã kiểm tồn tại |
| T3 | Bài học "AI verification discipline" rút từ AI_FAILURE_AUDIT #1–#25: phân loại lỗi AI, lỗi nào chỉ test / chạy thật mới bắt được | AI Verification Discipline | §3 | Số entry và phân loại khớp file audit | ✅ 26/26 entry (thêm #26 từ 3.1), 6 nhóm, 6 lớp kiểm chứng (16/26 do chạy thật) |
| T4 | Phân tích chỗ còn thiếu (Next.js 16 / Server Components, PostgreSQL + OAuth 2.1, Sentry / OpenTelemetry, Lighthouse ≥ 95, AST thay regex) → map vào Homework 1–3 và Bonus A1–A4 | Gap → roadmap | §4 | Mỗi chỗ thiếu có hạng mục lab tương ứng | ✅ 8 chỗ thiếu → HW1–3, Bonus A1–A4, tự học, khi deploy |
| T5 | Chuẩn bị Live Defense: Phase 1 (60 giây, không AI), Phase 2 (quy trình debug có AI và cách phản biện AI), Phase 3 (bảo vệ lịch sử commit); trả lời Challenge A–D bằng code trong repo | Live Defense & Challenge Bank | §5 | Mỗi câu trả lời trỏ tới file:dòng | ✅ 3 phase + A–D trỏ file:dòng; Phase 1 sửa cho khớp code (có route avatar Multer) |
| T6 | Đánh dấu ✅ toàn bộ Lab 6 trong TASK_DECOMPOSITION và README | Hoàn tất | `TASK_DECOMPOSITION.md`, `README.md` | Bảng tổng quan 8/8 ✅ | ✅ 8/8; thêm ảnh bằng chứng PNG có tổ chức trong `docs/evidence/` |

### Kế hoạch commit (2)

| Commit | Task | Nội dung |
|---|---|---|
| 1 | — | Bản phân rã này |
| 2 | T1–T6 | Tài liệu career skills + đánh dấu ✅ + README hoàn chỉnh |

### Rủi ro & quyết định

| Rủi ro | Quyết định |
|---|---|
| Thống kê thị trường 2026 trên slide chưa kiểm chứng độc lập | Ghi rõ "theo Slide 16"; không suy diễn thêm ngoài số liệu đó |
| Tài liệu thành "lời tự khen" | Mỗi khẳng định phải có đường dẫn file / test / link run; tự đánh giá có mức "Một phần" và "Chưa" |
| Chỉ có tài liệu, không có code để test | Kiểm chứng bằng cách mở từng đường dẫn và chạy lại lệnh test được trích dẫn |

**Tiêu chí hoàn thành:**
- [x] §1–§5 đầy đủ trong `docs/exercise-3.2-career-skills.md`
- [x] 6/6 kỹ năng có bằng chứng trỏ tới file có thật
- [x] Mỗi chỗ thiếu có kế hoạch gắn với Homework / Bonus (Next.js/OAuth 2.1 ghi "tự học ngoài Lab 6", Mongoose 9 ghi "khi deploy thật")
- [x] Challenge A–D có câu trả lời trỏ tới code
- [x] Bảng tổng quan 8/8 exercise ✅

Tài liệu: [docs/exercise-3.2-career-skills.md](docs/exercise-3.2-career-skills.md) · Ảnh bằng chứng: [docs/evidence/README.md](docs/evidence/README.md)



---

# HOMEWORK (mỗi bài đúng 10 commit)

| Bài | Thư mục | Slide |
|---|---|---|
| HW1 — Media Social Platform | mở rộng `apps/web`, `apps/api` | 19, 30 |
| HW2 — Custom Web-Dev MCP Server & QA Agent | `packages/a11y-dev-agent` | 31 |
| HW3 — Man Dan FC Crisis & Table Tracker, CI/CD & Observability | `apps/mandan-tracker` | 21, 32 |

Tài liệu: `docs/homework/` · Bằng chứng: `docs/evidence/hw<n>-*/`. Commit 10 của mỗi bài (kiểm chứng + bằng chứng + `AI_FAILURE_AUDIT`) làm sau khi xong phần code của cả 3 bài.

---

## Homework 1 — Media Social Platform (Stories, Optimistic UI, Signed Upload)

**Mục tiêu:** Mở rộng feed Lab 6 thành mạng xã hội media đúng contract Slide 30: Story hết hạn sau 24 giờ (TTL index), đăng bài với React 19 `useOptimistic` không bị nhân đôi card khi Pusher đẩy về, chống double-submit bằng `clientRequestId`, chữ ký Cloudinary sống tối đa 1 giờ (`ttl: 3600`), index `{ createdAt: 1 }`, component `EvidencePostCard` đạt WCAG.

### Phân rã task (WBS)

| ID | Task | Yêu cầu (Slide 30) | File dự kiến | Cách kiểm chứng |
|---|---|---|---|---|
| T1 | `clientRequestId` + unique partial index, POST lặp lại trả bài cũ (200) | Idempotency | `apps/api/src/models/Post.ts`, `repositories/postRepository.ts`, `routes/posts.ts` | Vitest: gửi 2 lần → 1 bài, publish 1 lần |
| T2 | Index `{ createdAt: 1 }`, `ttl: 3600` trong `/media/sign` | Index + signature TTL | `Post.ts`, `lib/cloudinary.ts` | Vitest: response có `ttl: 3600` |
| T3 | Story model, TTL index `expiresAt` (24 giờ), routes `/api/v2/stories`, Pusher `stories/inserted` | Ephemeral stories | `models/Story.ts`, `repositories/storyRepository.ts`, `routes/stories.ts` | Vitest: tạo / list / lọc story hết hạn |
| T4 | Zod contract web: Story, `ttl`, `clientRequestId`; hook `useStories` | Typed contract | `apps/web/src/types/*`, `hooks/useStories.ts` | Vitest parse contract |
| T5 | `StoriesCarousel` dùng bàn phím được, có `aria-label` | WCAG 2.2 | `components/StoriesCarousel.tsx` | axe 0 vi phạm |
| T6 | `StoryComposer` (tái dùng pipeline signed upload 3 bước) | Signed direct upload | `components/StoryComposer.tsx` | Đăng story thật |
| T7 | `useOptimistic` cho bài viết, ghép bằng `clientRequestId` | Optimistic UI không nhân đôi | `components/PostComposer.tsx`, `lib/feed.ts` | Vitest reducer |
| T8 | `EvidencePostCard` theo contract | Component contract | `components/EvidencePostCard.tsx` | axe + Vitest |
| T9 | Test bổ sung: Vitest + Playwright E2E stories | Test coverage | `*.test.ts`, `e2e/stories.e2e.ts` | `npm test`, `npm run test:e2e` |
| T10 | Kiểm chứng thật + bằng chứng + `AI_FAILURE_AUDIT` | Verification | `docs/homework/hw1-*.md`, `docs/evidence/hw1-*/` | Chạy toàn bộ pipeline |

### Kế hoạch commit (10)

| # | Commit | Task |
|---|---|---|
| 1 | `docs(plan): decompose Homework 1 media social platform` | Kế hoạch |
| 2 | `feat(api): clientRequestId idempotency, createdAt:1 index, 1h signature ttl` | T1, T2 |
| 3 | `feat(api): ephemeral stories with 24h TTL index and Pusher delta` | T3 |
| 4 | `feat(web): story/post Zod contracts and useStories hook` | T4 |
| 5 | `feat(web): accessible StoriesCarousel` | T5 |
| 6 | `feat(web): StoryComposer with signed direct upload` | T6 |
| 7 | `feat(web): useOptimistic posts deduplicated by clientRequestId` | T7 |
| 8 | `feat(web): EvidencePostCard component` | T8 |
| 9 | `test: Homework 1 unit and E2E coverage` | T9 |
| 10 | `docs(hw1): verify Homework 1 and record evidence` | T10 |

### Rủi ro & quyết định

| Rủi ro | Quyết định |
|---|---|
| Card optimistic và card thật từ Pusher cùng hiện (nhân đôi) | Client sinh `clientRequestId` (UUID); ẩn card tạm khi bài thật cùng id về qua HTTP hoặc Pusher |
| Bấm "Đăng" 2 lần / retry mạng tạo 2 bài | Unique partial index `{ authorUid, clientRequestId }`; request lặp lại → 200 trả bài cũ |
| Test API phải có MongoDB | Repository pattern: route nhận repo qua tham số, test dùng repo in-memory |
| Story hết hạn nhưng TTL monitor của MongoDB chạy ~60 giây/lần | Query luôn lọc thêm `expiresAt > now` |
| Chữ ký upload bị dùng lại lâu | Cloudinary từ chối timestamp cũ hơn 1 giờ; API trả `ttl: 3600` để client biết |



---

## Homework 2 — Custom Web-Dev MCP Server & QA Agent (`packages/a11y-dev-agent`)

**Mục tiêu:** Nâng 2 package của Exercise 2.1/2.2 thành một bộ công cụ QA thật (Slide 31). Gồm 1 MCP server có 3 tool: `scan_env_secrets` (AST + regex, thay regex thuần của 2.1), `audit_wcag_route` (đọc accessibility tree thật của trang bằng Playwright + axe-core), `propose_a11y_patch` (tool **MUTATING**: sinh unified diff rồi ghi file). Kèm 1 ToolLoopAgent (AI SDK v7 + Gemini) chạy tối đa 15 bước (`isStepCount(15)`) và bắt buộc người dùng duyệt trước khi tool mutating chạy (`toolApproval: { propose_a11y_patch: 'user-approval' }`).

### Phân rã task (WBS)

| ID | Task | Yêu cầu (Slide 31) | File dự kiến | Cách kiểm chứng |
|---|---|---|---|---|
| T1 | Khởi tạo package: `package.json`, `tsconfig`, ESLint, Vitest, `AGENTS.md`, MCP server v2 rỗng chạy qua stdio | MCP v2 server | `packages/a11y-dev-agent/*`, `src/server.ts` | `npm run typecheck`, server liệt kê 0 tool |
| T2 | `scan_env_secrets`: AST (TypeScript compiler API) bắt `process.env.*` / `import.meta.env.*` không có tiền tố `VITE_` trong code client, cộng regex bắt secret dạng chuỗi (API key, private key, connection string) | AST + regex, không false positive trong comment / chuỗi thường | `src/tools/scanEnvSecrets.ts` | Vitest với fixture "bẩn" / "sạch" |
| T3 | `audit_wcag_route`: mở route bằng Playwright, đọc ARIA snapshot + chạy axe-core, trả về danh sách vi phạm có selector | Playwright a11y tree | `src/tools/auditWcagRoute.ts` | Chạy trên trang fixture có lỗi cài sẵn |
| T4 | `propose_a11y_patch`: nhận file + đoạn cần thay, sinh **unified diff**, kiểm tra cú pháp TSX sau khi vá rồi mới ghi file; annotation `destructiveHint: true` | Mutating tool + unified diff | `src/tools/proposeA11yPatch.ts` | Vitest: diff đúng, path ngoài repo bị chặn, code lỗi cú pháp không được ghi |
| T5 | Sandbox đường dẫn (chỉ trong repo root), giới hạn kích thước file, Streamable HTTP có Origin guard | Security | `src/lib/sandbox.ts`, `src/http.ts` | Vitest: `../`, symlink, file > 1MB bị từ chối |
| T6 | ToolLoopAgent: Gemini + `@ai-sdk/mcp` client, `stopWhen: isStepCount(15)`, `toolApproval: { propose_a11y_patch: 'user-approval' }` | Bounded agent + approval gate | `src/agent/agent.ts` | Agent dừng đúng ≤ 15 bước |
| T7 | CLI duyệt patch: hiện diff, hỏi y/n, giữ nguyên lịch sử hội thoại qua các vòng duyệt (`result.responseMessages`) | Human-in-the-loop | `src/agent/cli.ts` | Từ chối → file không đổi |
| T8 | Báo cáo kết quả (Markdown): secret, vi phạm WCAG, patch đã duyệt / bị từ chối | Report | `src/agent/report.ts` | Report đúng định dạng |
| T9 | Test: Vitest cho 3 tool + agent dùng mock model (`MockLanguageModelV3`) | Test coverage | `test/*.test.ts` | `npm test` |
| T10 | Kiểm chứng thật (Gemini thật trên `apps/web`) + bằng chứng + `AI_FAILURE_AUDIT` + job CI | Verification | `docs/homework/hw2-*.md`, `docs/evidence/hw2-*/` | Chạy toàn bộ pipeline |

### Kế hoạch commit (10)

| # | Commit | Task |
|---|---|---|
| 1 | `docs(plan): decompose Homework 2 a11y dev agent` | Kế hoạch |
| 2 | `chore(a11y-agent): scaffold MCP v2 server package` | T1 |
| 3 | `feat(a11y-agent): AST + regex scan_env_secrets tool` | T2 |
| 4 | `feat(a11y-agent): Playwright audit_wcag_route tool` | T3 |
| 5 | `feat(a11y-agent): mutating propose_a11y_patch with unified diff` | T4 |
| 6 | `feat(a11y-agent): path sandbox and origin-guarded HTTP transport` | T5 |
| 7 | `feat(a11y-agent): bounded ToolLoopAgent with approval gate` | T6 |
| 8 | `feat(a11y-agent): approval CLI and markdown report` | T7, T8 |
| 9 | `test(a11y-agent): tool and mock-model agent coverage` | T9 |
| 10 | `docs(hw2): verify Homework 2 and record evidence` | T10 |

### Rủi ro & quyết định

| Rủi ro | Quyết định |
|---|---|
| Regex báo nhầm secret trong comment / tên biến (bài học #11, #13 của 2.1) | Dùng AST: chỉ xét node `PropertyAccessExpression` thật; regex chỉ áp lên string literal |
| Agent tự ghi file sai / phá code | Tool mutating luôn qua `toolApproval: 'user-approval'`; kiểm tra cú pháp TSX trước khi ghi; patch dạng unified diff để người duyệt đọc được |
| Path traversal (`../../.env`) qua tham số tool | Resolve tuyệt đối + kiểm tra nằm trong repo root; chặn `.env*`, `node_modules`, `.git` |
| Agent chạy vòng lặp vô hạn / tốn quota Gemini | `stopWhen: isStepCount(15)` |
| Mất lịch sử hội thoại giữa các vòng duyệt (lỗi #19 của 2.2) | Nối `result.responseMessages` vào messages trước khi gửi quyết định duyệt |
| Chrome sandbox khi chạy bằng root (CI / container) | Cờ `A11Y_BROWSER_NO_SANDBOX=true` chỉ bật khi cần |



---

## Homework 3 — Man Dan FC Streak Tracker, CI/CD & Observability (`apps/mandan-tracker`)

> **Đính chính (commit 10):** kế hoạch dưới đây hiểu sai Slide 21. App phải là "Crisis & Table Tracker": chuỗi thua, bảng xếp hạng kèm khoảng cách của đội áp chót, story phản ứng của fan. Đã sửa ở commit 10, xem `AI_FAILURE_AUDIT.md` #38 và [tài liệu HW3](docs/homework/hw3-mandan-tracker.md). Nội dung cũ được giữ để đối chiếu.

**Mục tiêu:** Một app React 19 + Vite nhỏ theo dõi chuỗi trận của Man Dan FC (chuỗi hiện tại, chuỗi thắng dài nhất, chuỗi bất bại, phong độ 5 trận gần nhất), dữ liệu là file JSON trong repo được validate bằng Zod. Kèm theo đủ phần vận hành của Slide 32: CI/CD trên GitHub Actions, Lighthouse ≥ 95 cho cả 4 hạng mục (chặn merge nếu tụt), Sentry RUM (lỗi + Web Vitals + trace, source map upload), và deploy lên Vercel có URL live.

### Phân rã task (WBS)

| ID | Task | Yêu cầu (Slide 32) | File dự kiến | Cách kiểm chứng |
|---|---|---|---|---|
| T1 | Scaffold Vite + React 19 + TS strict, ESLint, Vitest, `AGENTS.md` | Project setup | `apps/mandan-tracker/*` | `npm run build` |
| T2 | Dữ liệu trận `src/data/matches.json` + Zod schema; streak engine thuần (chuỗi hiện tại, dài nhất, bất bại, form 5 trận, thống kê W/D/L) | Streak logic | `src/data/*`, `src/lib/streaks.ts` | Vitest: dữ liệu rỗng, toàn thắng, xen kẽ, hoà phá chuỗi |
| T3 | UI: thẻ chuỗi hiện tại, form guide (chữ + màu, không chỉ màu), bảng lịch sử có `<caption>` / `scope`, lọc theo giải | WCAG 2.2 AA | `src/components/*` | axe 0 vi phạm |
| T4 | Tối ưu Lighthouse: không font ngoài, CSS nhẹ, meta SEO, `robots.txt`, favicon SVG, cấu hình `lighthouserc` | Lighthouse ≥ 95 | `index.html`, `public/*`, `lighthouserc.json` | `npm run lighthouse` local |
| T5 | Sentry RUM: `@sentry/react` (browser tracing, Web Vitals, ErrorBoundary), release theo commit SHA, tắt khi không có DSN, không gửi PII | Observability | `src/lib/sentry.ts`, `src/main.tsx` | Lỗi thử xuất hiện trên Sentry |
| T6 | Source map: `@sentry/vite-plugin` upload trong CI rồi xoá khỏi bundle | Readable stack traces | `vite.config.ts` | Stack trace trên Sentry trỏ đúng file `.tsx` |
| T7 | E2E Playwright + axe cho trang chính và bộ lọc | Test | `e2e/*.e2e.ts` | `npm run test:e2e` |
| T8 | GitHub Actions: quality → e2e → Lighthouse CI (assert ≥ 0.95) → deploy Vercel (preview cho PR, production cho `main`) | CI/CD | `.github/workflows/mandan-tracker.yml`, `vercel.json` | Run xanh, PR có preview URL |
| T9 | Deploy live + README (URL, kiến trúc, runbook khi Sentry báo lỗi) | Live URL + runbook | `apps/mandan-tracker/README.md` | Mở URL live |
| T10 | Kiểm chứng thật + bằng chứng (Lighthouse report, Sentry issue, run CI) + `AI_FAILURE_AUDIT` | Verification | `docs/homework/hw3-*.md`, `docs/evidence/hw3-*/` | Chạy toàn bộ pipeline |

### Kế hoạch commit (10)

| # | Commit | Task |
|---|---|---|
| 1 | `docs(plan): decompose Homework 3 Man Dan FC streak tracker` | Kế hoạch |
| 2 | `chore(mandan): scaffold Vite + React 19 tracker app` | T1 |
| 3 | `feat(mandan): match data contract and streak engine` | T2 |
| 4 | `feat(mandan): accessible streak dashboard and match history` | T3 |
| 5 | `perf(mandan): Lighthouse-first HTML, SEO meta and lighthouserc` | T4 |
| 6 | `feat(mandan): Sentry RUM with tracing, web vitals and error boundary` | T5, T6 |
| 7 | `test(mandan): Playwright + axe E2E` | T7 |
| 8 | `ci(mandan): quality, E2E, Lighthouse CI gate and Vercel deploy` | T8 |
| 9 | `docs(mandan): live URL, architecture and incident runbook` | T9 |
| 10 | `docs(hw3): verify Homework 3 and record evidence` | T10 |

### Rủi ro & quyết định

| Rủi ro | Quyết định |
|---|---|
| Lighthouse dao động giữa các lần chạy | LHCI chạy 3 lần lấy median; không font / ảnh ngoài; app tĩnh không gọi API |
| Bundle Sentry làm giảm điểm Performance | Chỉ bật tracing + Web Vitals (không Replay); `tracesSampleRate` thấp ở production |
| Lộ DSN / auth token | DSN là public theo thiết kế (để `VITE_SENTRY_DSN` trong Vercel env); `SENTRY_AUTH_TOKEN` chỉ là GitHub secret, không bao giờ có tiền tố `VITE_` |
| Source map lộ code nguồn trên URL public | Upload lên Sentry rồi xoá `*.map` khỏi `dist` trước khi deploy |
| Dữ liệu JSON nhập sai làm app crash | Zod validate lúc build/test; dữ liệu lỗi → test đỏ, không deploy |
| Màu W/D/L không đủ cho người mù màu | Luôn có chữ (Thắng / Hoà / Thua) + `aria-label`, kiểm tra tương phản bằng axe |
| Deploy từ CI cần token Vercel | `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` là GitHub secrets; job deploy chỉ chạy khi các job trước xanh |

---

## Trạng thái Homework

| Bài | Trạng thái | Tài liệu |
|---|---|---|
| HW1 — Media Social Platform | ✅ Hoàn thành (10 commit) | [docs/homework/hw1-media-social.md](docs/homework/hw1-media-social.md) |
| HW2 — Custom WebDev MCP Server & QA Agent | ✅ Hoàn thành (10 commit) | [docs/homework/hw2-a11y-dev-agent.md](docs/homework/hw2-a11y-dev-agent.md) |
| HW3 — Man Dan FC Crisis & Table Tracker | ✅ Hoàn thành (10 commit) | [docs/homework/hw3-mandan-tracker.md](docs/homework/hw3-mandan-tracker.md) |

---

## Bonus A1 — Optimistic UI, Idempotency & Offline Queue (`apps/web`, `apps/api`)

**Mục tiêu (Slide 36):** "Handling flaky networks and double-submit races in React 19 + Express 5". Slide nêu 3 lỗi phải chặn và 3 cách làm phải có:

| Lỗi (Slide 36) | Cách làm (Slide 36) | Có từ HW1 | Phần A1 làm thêm |
|---|---|---|---|
| Duplicate Cards | `useOptimistic` + `clientRequestId`, "filter incoming Pusher events" | Card tạm và bài thật ghép theo `clientRequestId` | Sự kiện Pusher và lần tải feed đầu tiên cũng dọn bài đang nằm trong hàng đợi |
| Ghost Rollback | "rollback hooks, retry affordances, explicit failure banners" | Chỉ có dòng lỗi trong form, không có timeout | Timeout bằng `AbortController`, banner lỗi, nút Thử lại và Huỷ |
| Double-Submit Races | "unique index … return cached HTTP 200 responses safely" | Unique partial index, POST lặp lại trả 200 | Header `Idempotent-Replayed: true`, test 2 request đồng thời |
| (Offline) | "IndexedDB Offline Queue … 'Pending Sync' badge … flush upon the window 'online' event" | Chưa có | Toàn bộ |

### Phân rã task (WBS)

| ID | Task | Yêu cầu (Slide 36) | File dự kiến | Cách kiểm chứng |
|---|---|---|---|---|
| T1 | Outbox IndexedDB có kiểu, đọc ra phải qua Zod, có version và migration | IndexedDB Offline Queue | `apps/web/src/lib/outbox.ts` | Vitest + `fake-indexeddb`: ghi, đọc lại sau khi mở lại DB, bản ghi hỏng bị loại |
| T2 | Máy trạng thái `pending / syncing / failed` (synced = xoá khỏi hàng đợi), phân loại lỗi, timeout từng bước | Ghost Rollback | `src/lib/postSync.ts`, `src/lib/mediaUpload.ts` | Vitest với đồng hồ giả: request treo phải kết thúc bằng lỗi timeout |
| T3 | Badge "Đang chờ đồng bộ", banner lỗi `role="alert"`, nút Thử lại / Huỷ ≥ 44px có tên riêng cho từng bài | 'Pending Sync' badge, failure banners, retry | `src/hooks/useOutbox.ts`, `src/components/*` | Playwright + axe |
| T4 | Tự gửi lại khi có sự kiện `online` và khi mở app; backoff có giới hạn; không chạy 2 lượt cho cùng 1 bài | Flush upon 'online' | `src/lib/outboxEngine.ts` | Vitest: gọi flush nhiều lần chỉ có 1 request |
| T5 | Lưu cả ảnh (Blob ≤ 5MB). Có mạng mới xin chữ ký → upload → lưu; upload xong thì nhớ `mediaUrl` để lần sau không upload lại | Store failed network requests locally | `src/lib/outbox.ts` (schema v2) | Vitest: migration v1 → v2 giữ dữ liệu, Blob đọc ra đúng byte |
| T6 | Sự kiện Pusher / feed có `clientRequestId` đang chờ thì ghép bài thật và dọn outbox | Filter incoming Pusher events | `src/hooks/useSocialFeed.ts`, `src/App.tsx` | Playwright: mất response nhưng Pusher báo bài đã lưu |
| T7 | API: replay trả đúng body cũ kèm `Idempotent-Replayed: true`; 2 request song song chỉ tạo 1 bài | Express 5 Unique Index | `apps/api/src/routes/*.ts` | Supertest + `Promise.all` |
| T8 | E2E 3 kịch bản: offline → online, double-click, timeout → rollback | Cả 3 lỗi | `apps/web/e2e/offline.e2e.ts` | `npm run test:e2e` |
| T9 | Bằng chứng, tài liệu, `AI_FAILURE_AUDIT` | Verification | `docs/bonus/a1-offline-queue.md`, `docs/evidence/bonus-a1-offline-queue/` | Chạy lại toàn bộ pipeline, CI xanh |

### Kế hoạch commit (10)

| # | Commit | Task |
|---|---|---|
| 1 | `docs(plan): decompose Bonus A1 optimistic UI, idempotency and offline queue` | Kế hoạch |
| 2 | `feat(web): add Zod-validated IndexedDB outbox for queued posts` | T1 |
| 3 | `feat(web): add post sync state machine with per-step timeouts` | T2 |
| 4 | `feat(web): show pending sync badge and failure banner with retry and discard` | T3 |
| 5 | `feat(web): flush the outbox on reconnect and startup with bounded backoff` | T4 |
| 6 | `feat(web): persist queued images and resume uploads after reload` | T5 |
| 7 | `feat(web): settle queued posts from Pusher events and the initial feed` | T6 |
| 8 | `feat(api): mark idempotent replays and cover concurrent duplicate posts` | T7 |
| 9 | `test(web): cover offline sync, double submit and timeout rollback end to end` | T8 |
| 10 | `docs(bonus-a1): verify Bonus A1 and record evidence` | T9 |

### Rủi ro & quyết định

| Rủi ro | Quyết định |
|---|---|
| Gửi lại làm trùng bài | `clientRequestId` sinh một lần lúc bấm Đăng và là khoá chính của outbox; mọi lần gửi lại dùng đúng id đó, server có unique index |
| Hai tab cùng gửi một bài | Khoá theo từng bài bằng Web Locks (`ifAvailable`); trình duyệt không hỗ trợ thì vẫn an toàn nhờ server |
| `navigator.onLine` là `true` nhưng mạng không dùng được | Không dựa riêng vào cờ này: lỗi mạng khi gửi cũng đưa bài về hàng đợi |
| Server lỗi kéo dài, client gửi lại mãi | Tự gửi lại tối đa 5 lần, giãn cách tăng dần và có trần; hết lượt thì chuyển `failed` để người dùng quyết định |
| Timeout xảy ra sau khi server đã lưu | Bấm Thử lại gửi cùng id, server trả lại bài cũ (200) |
| Máy dùng chung: người khác đăng nhập thấy bài chờ của mình | Mỗi bài gắn `authorUid`; chỉ hiện và chỉ gửi bài của người đang đăng nhập |
| Trình duyệt chặn IndexedDB | Chuyển sang hàng đợi trong bộ nhớ: vẫn đăng được, chỉ mất bài chờ khi đóng tab |
| Tải lại trang khi đang offline | Ngoài phạm vi: app chưa có service worker nên không mở được khi offline; bài chờ vẫn còn và được gửi ở lần mở app kế tiếp |
| Thêm thư viện | Chỉ thêm `fake-indexeddb` (devDependency); IndexedDB dùng API gốc, không thêm gì vào bundle |

---

## Trạng thái Bonus

| Bài | Trạng thái | Tài liệu |
|---|---|---|
| Bonus A1 — Optimistic UI, Idempotency & Offline Queue | ✅ Bonus A1 hoàn tất (10 commit) | [docs/bonus/a1-offline-queue.md](docs/bonus/a1-offline-queue.md) |
| Bonus A2 — PostgreSQL + MongoDB Polyglot Bridge | ✅ Bonus A2 hoàn tất (10 commit) | [docs/bonus/a2-polyglot-db.md](docs/bonus/a2-polyglot-db.md) |
| Bonus A3 — Streamable HTTP MCP PR Reviewer | ✅ Bonus A3 hoàn tất (10 commit). Chờ secret `GEMINI_API_KEY` để chạy với Gemini thật | [docs/bonus/a3-pr-reviewer.md](docs/bonus/a3-pr-reviewer.md) |
| Bonus A4 — Security, Magic-Byte Sniffing & INP Hardening | ✅ Bonus A4 hoàn tất (10 commit). Chờ `GOOGLE_GENERATIVE_AI_API_KEY` để chạy với Gemini thật | [docs/bonus/a4-hardening.md](docs/bonus/a4-hardening.md) |

---

## Bonus A2 — Dual-Database Polyglot Bridge: PostgreSQL + MongoDB (`apps/api`)

**Mục tiêu (Slide 37):** mỗi loại dữ liệu nằm ở DB hợp với nó.

| Miền dữ liệu | Engine | Yêu cầu bắt buộc (Slide 37) | Hiện trạng trước A2 |
|---|---|---|---|
| Users, Roles & RBAC | PostgreSQL (Prisma) | "Normalized users, roles, and user_roles … indexed foreign key constraints" | Chỉ có uid trong token Firebase, chưa có phân quyền |
| Moderation Audit Log | PostgreSQL (Prisma) | "immutable, append-only … Parameterized SQL inserts with a composite index over (target_id, action_timestamp)" | Chưa có; nút "Xác minh" chỉ đổi trạng thái trên trình duyệt |
| Social Posts, Reels & Feed | MongoDB 8 (Mongoose) | "Indexed createdAt, clientRequestId deduplication, and fullDocument change stream … piping to Pusher" | Có index và dedupe; route tự phát Pusher, chưa có change stream |
| Rate Limit (tuỳ chọn) | Redis | "Atomic sliding window INCR and EXPIRE … securing the /api/v2/media/sign route" | Chưa có |

### Phân rã task (WBS)

| ID | Task | Yêu cầu (Slide 37) | File dự kiến | Cách kiểm chứng |
|---|---|---|---|---|
| T1 | `docker-compose.yml` (postgres 17, redis 7, chỉ bind 127.0.0.1, healthcheck), khởi tạo Prisma 7 + driver adapter, script `db:*`, `.env.example` | PostgreSQL (Prisma ORM) | `docker-compose.yml`, `apps/api/prisma.config.ts`, `src/lib/prisma.ts`, `src/env.ts` | Container healthy, Prisma kết nối được, test env |
| T2 | Schema + migration `users`, `roles`, `user_roles`; seed role `moderator` | Normalized tables, indexed FK | `apps/api/prisma/*` | Integration test: FK và unique bị vi phạm thì PostgreSQL từ chối |
| T3 | `moderation_audit_log` + trigger chặn UPDATE / DELETE / TRUNCATE, INSERT tham số hoá | Immutable, composite index | `prisma/migrations/*`, `src/repositories/auditLogRepository.ts` | Integration test: SQL thô cũng không sửa, xoá được; chuỗi SQL injection được lưu như dữ liệu |
| T4 | Đồng bộ user Firebase → PostgreSQL ở lần đầu xác thực (upsert) | Identity | `src/repositories/userRepository.ts`, `src/middleware/syncUser.ts` | Nhiều request đầu tiên cùng lúc chỉ tạo 1 dòng |
| T5 | `requireRole('moderator')`, `POST /api/v2/posts/:id/verify` ghi Mongo + audit log | RBAC, Governance | `src/middleware/requireRole.ts`, `src/services/moderation.ts` | Test lỗi ở từng phía, đối soát lại sau khi sập giữa chừng |
| T6 | Change stream `fullDocument` → Pusher, dedupe với route | Change Streams | `src/realtime/changeStream.ts` | Chạy với MongoDB replica set thật |
| T7 | Sliding window bằng Redis cho `/media/sign` → 429 + `Retry-After` | INCR / EXPIRE | `src/middleware/rateLimit.ts` | Redis thật: nhiều request song song không vượt hạn mức |
| T8 | Job CI `integration` có service container postgres + redis | Verification | `.github/workflows/ci.yml` | Run xanh |
| T9 | Bằng chứng, tài liệu, `AI_FAILURE_AUDIT` | Verification | `docs/bonus/a2-polyglot-db.md`, `docs/evidence/bonus-a2-polyglot-db/` | Chạy lại toàn bộ pipeline |

### Kế hoạch commit (10)

| # | Commit | Task |
|---|---|---|
| 1 | `docs(plan): decompose Bonus A2 PostgreSQL and MongoDB polyglot bridge` | Kế hoạch |
| 2 | `chore(api): add local Postgres and Redis containers and initialise Prisma` | T1 |
| 3 | `feat(api): add normalized users, roles and user_roles tables with seed` | T2 |
| 4 | `feat(api): add append-only moderation audit log enforced by PostgreSQL triggers` | T3 |
| 5 | `feat(api): sync Firebase users into PostgreSQL on first authentication` | T4 |
| 6 | `feat(api): let moderators verify posts with an audited two-database write` | T5 |
| 7 | `feat(api): pipe MongoDB change streams to Pusher without duplicate events` | T6 |
| 8 | `feat(api): rate limit upload signing with a Redis sliding window` | T7 |
| 9 | `ci(api): run integration tests against Postgres, Redis and MongoDB` | T8 |
| 10 | `docs(bonus-a2): verify Bonus A2 and record evidence` | T9 |

### Rủi ro & quyết định

| Rủi ro | Quyết định |
|---|---|
| Không có transaction chung cho PostgreSQL và MongoDB | Ghi ý định (`requested`) vào audit log TRƯỚC, rồi mới sửa MongoDB, rồi ghi kết quả (`completed` / `failed`). Không bao giờ có thay đổi mà không có log; sập giữa chừng thì lúc khởi động đối soát lại theo `correlation_id` |
| Append-only chỉ là quy ước trong code | Trigger trong PostgreSQL chặn cả SQL thô. Owner của bảng vẫn gỡ được trigger, nên production cần một role riêng chỉ có INSERT / SELECT |
| PostgreSQL hoặc Redis chưa bật làm hỏng HW1 | `DATABASE_URL`, `REDIS_URL` không bắt buộc: thiếu thì ghi log rõ, đăng bài vẫn chạy. Route phân quyền trả 503 thay vì cho qua |
| Redis sập giữa chừng | Cho qua (fail-open) và ghi log: route đã có Firebase Bearer, rate limit chỉ chống lạm dụng |
| Change stream và route cùng phát một bài | Đi chung một bộ phát có dedupe; client vẫn dedupe theo `_id` |
| MongoDB standalone không có change stream | Kiểm tra `hello.setName` trước; không hỗ trợ thì ghi log và chỉ dùng đường phát của route |
| Nhãn `latest` của `prisma` đang là `8.0.0-rc.43` | Ghim chính xác `7.10.1` (stable) cho `prisma`, `@prisma/client`, `@prisma/adapter-pg` |
| Integration test làm bẩn dữ liệu dev | Dùng database riêng, tên phải kết thúc bằng `_test`, không thì test từ chối chạy |

**Trạng thái:** ✅ Bonus A2 hoàn tất ngày 2026-12-17 (10 commit). Tài liệu: [docs/bonus/a2-polyglot-db.md](docs/bonus/a2-polyglot-db.md).

---

## Bonus A3 — Streamable HTTP MCP PR Reviewer (`packages/mcp-pr-reviewer`)

**Mục tiêu (Slide 38):** "Deploy a stateless MCP HTTP server that audits GitHub Pull Requests automatically."

| Bước trên Slide 38 | Yêu cầu |
|---|---|
| 1. Stateless Endpoint | `POST /mcp`, Origin sai → 403, kiểm tra header `MCP-Protocol-Version`, đọc `Mcp-Method` |
| 2. Preview Environment | Dựng preview trong GitHub Actions; Playwright headless lấy accessibility snapshot, Chrome DevTools đo LCP, INP |
| 3. Model Protocol Binding | Gemini qua Interactions API của `@google/genai`, tool khai báo `snake_case`, chỉ dùng Streamable HTTP |
| 4. Review Automation | Bảng review Markdown trên PR, nêu rõ regression, bắt buộc người duyệt trước khi merge |
| Guardrail 01 | Secret và signing key không tới được workflow của PR từ fork |
| Guardrail 02 | Request không có Origin hợp lệ → 403 ngay (chống DNS rebinding) |
| Guardrail 03 | Bot chỉ đọc PR, không merge, không ghi vào `main` |

### Phân rã task (WBS)

| ID | Task | Yêu cầu (Slide 38) | File dự kiến | Cách kiểm chứng |
|---|---|---|---|---|
| T1 | Khung package: MCP v2, `zod/v4`, tsconfig strict, ESLint, Vitest, AGENTS.md; thêm vào CI | Nền tảng | `packages/mcp-pr-reviewer/*`, `ci.yml` | typecheck, lint, test, CI xanh |
| T2 | HTTP stateless: chỉ `POST /mcp`, bind 127.0.0.1, Origin allowlist, phiên bản giao thức, giới hạn body | Bước 1, Guardrail 02 | `src/httpServer.ts` | Gửi request thật: Origin sai và thiếu → 403, phiên bản sai → 400, body lớn → 413 |
| T3 | Tool `get_pr_diff`: GitHub REST chỉ đọc, bỏ file nhị phân và lockfile, giới hạn kích thước | Bước 1, Guardrail 03 | `src/lib/github.ts`, `src/lib/prDiff.ts`, `src/tools/getPrDiff.ts` | GitHub API giả bằng HTTP server thật; kiểm tra chỉ gửi GET |
| T4 | Tool `audit_preview_a11y`: ARIA snapshot + axe, chỉ host preview được phép | Bước 2 | `src/lib/previewAudit.ts`, `src/tools/auditPreviewA11y.ts` | Chromium thật trên trang có lỗi cố ý |
| T5 | Tool `measure_web_vitals`: LCP, CLS, INP với một tương tác thật qua CDP | Bước 2 | `src/lib/webVitals.ts`, `src/tools/measureWebVitals.ts` | Trang chậm cố ý phải cho INP cao hơn trang nhanh |
| T6 | Reviewer: Interactions API + MCP client, giới hạn số bước và thời gian, output Zod | Bước 3 | `src/reviewer/*` | Model giả theo kịch bản; quá số bước thì dừng |
| T7 | Bảng Markdown + một comment duy nhất được cập nhật | Bước 4 | `src/reviewer/reviewTable.ts`, `src/reviewer/stickyComment.ts` | Chạy hai lần chỉ có một comment; nội dung độc hại bị vô hiệu |
| T8 | Workflow ba job: dựng preview, review, đăng comment | Bước 2, 4, Guardrail 01, 03 | `.github/workflows/pr-review.yml` | Test đọc workflow: không `pull_request_target`, quyền tối thiểu |
| T9 | PR demo có lỗi a11y cố ý, bằng chứng, tài liệu | Verification | `docs/bonus/a3-pr-reviewer.md`, `docs/evidence/bonus-a3-pr-reviewer/` | Bot tự đăng bảng review trên PR thật |

### Kế hoạch commit (10)

| # | Commit | Task |
|---|---|---|
| 1 | `docs(plan): decompose Bonus A3 Streamable HTTP MCP PR reviewer` | Kế hoạch |
| 2 | `chore(pr-reviewer): scaffold the MCP v2 package with strict tooling` | T1 |
| 3 | `feat(pr-reviewer): serve stateless MCP over HTTP with Origin and version checks` | T2 |
| 4 | `feat(pr-reviewer): add read-only get_pr_diff tool with size limits` | T3 |
| 5 | `feat(pr-reviewer): add audit_preview_a11y tool for allowed preview hosts` | T4 |
| 6 | `feat(pr-reviewer): add measure_web_vitals tool for LCP, CLS and INP` | T5 |
| 7 | `feat(pr-reviewer): review pull requests with Gemini in a bounded tool loop` | T6 |
| 8 | `feat(pr-reviewer): publish one sticky Markdown review table per pull request` | T7 |
| 9 | `ci(pr-reviewer): review pull requests against preview builds with least privilege` | T8 |
| 10 | `docs(bonus-a3): verify Bonus A3 and record evidence` | T9 |

### Rủi ro & quyết định

| Rủi ro | Quyết định |
|---|---|
| Code trong PR chạy chung máy với key Gemini hoặc token ghi | Ba job riêng: job build chạy code PR và không có secret; job review chỉ chạy code của nhánh gốc, token chỉ đọc; job comment mới có quyền ghi comment |
| PR từ fork | Dùng `pull_request`, không dùng `pull_request_target`. GitHub không cấp secret cho fork; job comment bỏ qua, kết quả nằm ở trang tóm tắt của run |
| Chưa có `GEMINI_API_KEY`, hoặc Gemini lỗi, hết quota | Bỏ qua bước Gemini và ghi rõ trong comment. Bảng vẫn có phần đo được bằng axe và Chrome |
| Không biết lỗi nào do PR gây ra | Dựng cả bản trước và bản sau PR. Chỉ lỗi không có ở bản trước mới ghi là regression |
| Diff chứa câu lệnh lừa model (prompt injection) | Model chỉ có tool đọc và `submit_review`. Kết quả qua Zod, rồi được escape trước khi vào Markdown |
| Model tự chọn URL hoặc repo để gọi | Repo cố định ở cấu hình server. URL chỉ được thuộc danh sách preview |
| SDK cho qua request không có header `Origin` | Slide yêu cầu chặn cả trường hợp thiếu, nên kiểm tra Origin tự viết và đứng trước SDK |
| Số đo trên máy CI dao động | Đo nhiều lần, lấy trung vị; chỉ báo regression khi vượt ngưỡng cả tuyệt đối lẫn tương đối |
| Bot spam comment | Tìm comment cũ bằng dấu ẩn và tác giả là bot, sửa lại comment đó |

**Trạng thái:** ✅ Bonus A3 hoàn tất ngày 2026-12-17 (10 commit). Còn chờ secret `GEMINI_API_KEY` để chạy bước Gemini thật. Tài liệu: [docs/bonus/a3-pr-reviewer.md](docs/bonus/a3-pr-reviewer.md).

## Bonus A4 — Security, Magic-Byte Sniffing & INP Hardening (`apps/api`, `apps/web`)

**Mục tiêu (Slide 39):** "Closing the gap between a working student app and an enterprise-ready 2026 release."

| Yêu cầu trên Slide 39 | Trước A4 | Phải làm |
|---|---|---|
| Magic-byte sniffing (JPEG `FF D8 FF`, PNG `89 50 4E 47`), không tin `file.mimetype` | Chỉ có ở avatar (Exercise 1.2) | Kiểm tra cả ảnh bài viết và story: ở trình duyệt trước khi xin chữ ký, ở API trước khi lưu |
| Header nghiêm ngặt: CSP, HSTS preload, nosniff | Chỉ có ở `apps/mandan-tracker` | Middleware cho mọi response của Express 5 |
| CORS allowlist chi tiết | `WEB_ORIGIN` có trong env nhưng chưa được dùng | Preflight đúng, origin lạ bị từ chối |
| Gom token AI bằng `requestAnimationFrame` hoặc `startTransition` | Chưa có tính năng streaming | Endpoint gợi ý mô tả ảnh, giao diện stream có gom cập nhật, đo INP |
| Touch target tối thiểu 44×44 | CSS có `min-height` cho nút, chưa có test | Test mọi phần tử tương tác ở 360 px và 1280 px |
| Tương phản ≥ 4.5:1 ở dark theme | Chưa có dark theme | Design token, hai theme, axe cho cả hai |
| Vòng focus rõ, không bẫy bàn phím | Vòng focus `#f59e0b` chỉ tương phản 2.15:1 trên nền trắng | Vòng focus ≥ 3:1, E2E Tab, Shift+Tab, Esc cho mọi hộp thoại |

### Phân rã task (WBS)

| ID | Task | Yêu cầu (Slide 39) | File dự kiến | Cách kiểm chứng |
|---|---|---|---|---|
| T1 | Header bảo mật trên mọi response, kể cả 404 và lỗi | Strict Enterprise HTTP Headers | `apps/api/src/middleware/securityHeaders.ts` | Supertest: 200, 400, 401, 404 đều có đủ header |
| T2 | CORS allowlist từ env (Zod) | Granular CORS allowlists | `apps/api/src/middleware/cors.ts`, `src/env.ts` | Supertest: origin đúng, origin lạ, `null`, preflight |
| T3 | Thư viện chữ ký ảnh dùng chung; web kiểm tra byte đầu; API kiểm tra lại với Cloudinary | Magic-Byte File Sniffing | `packages/image-signature/`, `apps/web/src/lib/mediaUpload.ts`, `apps/api/src/lib/uploadedImage.ts` | File `.exe` đổi đuôi `.jpg` bị chặn ở cả hai phía; E2E: không có request xin chữ ký |
| T4 | Design token, dark theme, nút chuyển có nhớ lựa chọn | Contrast ≥ 4.5:1 | `apps/web/src/index.css`, `src/lib/theme.ts` | axe `color-contrast` trên mọi màn hình ở cả hai theme |
| T5 | Touch target, vòng focus, rà bẫy bàn phím | WCAG 2.2 AA, EAA | `apps/web/src/App.css`, `e2e/keyboard.e2e.ts`, `e2e/targets.e2e.ts` | Đo bounding box; Tab và Shift+Tab hết vòng trong từng hộp thoại |
| T6 | Endpoint gợi ý mô tả, trả text theo dòng chảy | AI Token-Streaming | `apps/api/src/routes/captions.ts`, `src/lib/captionModel.ts` | Model giả của AI SDK: stream, lỗi giữa chừng, client ngắt kết nối, 401, 429, 503 |
| T7 | Giao diện stream, gom cập nhật theo khung hình | INP Batching | `apps/web/src/lib/frameBatcher.ts`, `src/components/CaptionSuggestion.tsx` | Unit test đếm số lần cập nhật; E2E nhận gợi ý, dừng, lỗi |
| T8 | Đo INP có và không gom, Lighthouse và axe hai theme | INP, WCAG | `apps/web/e2e/inp.e2e.ts`, `apps/web/scripts/` | Event Timing của Chrome, CPU làm chậm, server stream thật |
| T9 | Bằng chứng, tài liệu | Verification | `docs/bonus/a4-hardening.md`, `docs/evidence/bonus-a4-hardening/` | Log header, CORS, magic byte, INP trước và sau |

### Kế hoạch commit (10)

| # | Commit | Task |
|---|---|---|
| 1 | `docs(plan): decompose Bonus A4 security, contrast and INP hardening` | Kế hoạch |
| 2 | `feat(api): send strict security headers on every response` | T1 |
| 3 | `feat(api): accept cross-origin requests only from an allowlist` | T2 |
| 4 | `feat(media): block disguised files before signing and before saving` | T3 |
| 5 | `feat(web): add design tokens and a remembered dark theme` | T4 |
| 6 | `feat(web): guarantee 44px targets, visible focus and no keyboard traps` | T5 |
| 7 | `feat(api): stream caption suggestions behind auth and a rate limit` | T6 |
| 8 | `feat(web): render streamed captions once per frame` | T7 |
| 9 | `test(web): measure INP with and without token batching` | T8 |
| 10 | `docs(bonus-a4): verify Bonus A4 and record evidence` | T9 |

### Rủi ro & quyết định

| Rủi ro | Quyết định |
|---|---|
| Ảnh bài viết không đi qua Express, nên API không có byte để kiểm tra | Giữ nguyên kiến trúc upload thẳng. Trình duyệt kiểm tra byte trước khi xin chữ ký; API hỏi Cloudinary định dạng và dung lượng thật trước khi lưu |
| Người dùng gọi thẳng API, bỏ qua bước kiểm tra ở trình duyệt | Bước ở trình duyệt chỉ để báo lỗi sớm. Bước quyết định nằm ở API |
| Cloudinary không trả lời khi kiểm tra | Từ chối bằng 503 và cho thử lại. Không lưu ảnh chưa kiểm tra |
| HSTS preload là cam kết lâu dài cho cả tên miền | Trình duyệt bỏ qua header này trên HTTP nên máy dev không bị ảnh hưởng. Việc đăng ký vào danh sách preload là của chủ tên miền, không làm ở đây |
| Express tự ghi đè CSP khi trả trang 404 mặc định | Thêm handler 404 dạng JSON của app |
| Chưa có `GOOGLE_GENERATIVE_AI_API_KEY` | Endpoint trả 503 và nói rõ chưa cấu hình; phần còn lại của app vẫn chạy. Test dùng model giả của AI SDK. Không ghi là đã chạy với Gemini thật |
| Gọi AI tốn tiền | Bắt buộc đăng nhập, giới hạn theo người dùng, giới hạn độ dài. Redis hỏng thì từ chối, khác với upload |
| Đo INP bằng cách dựng một bản "không gom" cố tình chậm | Hai bản dùng chung một component, chỉ khác hàm lên lịch. Trang đo nằm trong `e2e/`, không có trong bản build. Ghi đúng số đo được |
| Theme tối chớp nền sáng khi tải trang | Đặt theme trước khi React chạy, bằng một file script nhỏ trong `<head>` |

**Trạng thái:** ✅ Bonus A4 hoàn tất ngày 2026-12-17 (10 commit). Còn chờ `GOOGLE_GENERATIVE_AI_API_KEY` để chạy gợi ý mô tả với Gemini thật. Tài liệu: [docs/bonus/a4-hardening.md](docs/bonus/a4-hardening.md).




---

# MINI PROJECT — S3T Pulse: Verified Civic & Media Hub (Slide 40–44)

**Mục tiêu:** Gộp kiến thức Lab 1 → Lab 6 vào một nền tảng full-stack có 2 track — **Track A #JusticeForHimassTanVuu** (Reels Handcam 60fps, Recoil Telemetry HUD, hồ sơ bằng chứng, petition `$inc` real-time) và **Track B Man Dan FC** (chuỗi thua, khoảng cách áp chót, phản ứng fan) — cùng **hệ 2 agent**: WebMCP trong trình duyệt (có xin đồng ý người dùng) và MCP Server v2 + ToolLoopAgent cho QA. Có CI, Sentry, deploy live. Làm một mình, đặt trong `capstone/` của repo `lab06`. Tổng **15 commit**.

Dữ liệu hồ sơ và trận đấu là **dữ liệu mẫu, hư cấu, trung lập** (không thông tin cá nhân thật, không cáo buộc người thật). Video Reels tự sinh bằng `ffmpeg`, không dùng footage có bản quyền.

### Kiến trúc 4 lớp (Slide 42)

| Lớp | Công nghệ | Thư mục |
|---|---|---|
| Frontend | React 19 `createRoot`, React Router v7, TS strict (0 `any`), Zod, Split Context + `useReducer`, native `<dialog>` | `capstone/apps/web` |
| Backend & Media API | Express 5 async, Firebase v10 Bearer (401), Cloudinary signed upload, Pusher, change streams | `capstone/apps/api` |
| Data | MongoDB 8 (Mongoose 8): Post, Reel, Dossier, Petition; index `createdAt`, `clientRequestId` | Atlas, DB `s3t_pulse` |
| Dual-Agent | WebMCP + `requestUserInteraction` + `/llms.txt`; MCP Server v2 + ToolLoopAgent (`isStepCount(15)`, `toolApproval`) | `capstone/apps/web/src/webmcp`, `capstone/packages/mcp-audit` |

### Ma trận 6 lab → module (Slide 41)

| Lab | Kiến thức | Module trong S3T Pulse | Commit |
|---|---|---|---|
| Lab 1 | HTML5 ngữ nghĩa, Grid/Flex, WCAG AA | App shell có landmark, skip link, touch target 44px, drawer `@container` | 3 |
| Lab 2 | ES6+, DOM, async/await, React cơ bản | Điều hướng bàn phím tuỳ biến, validate phía client | 3, 7 |
| Lab 3 | Hooks, vòng đời, CSS Modules / token | Design token sáng/tối, custom hook dữ liệu + `AbortController`, view lọc dẫn xuất | 3, 4 |
| Lab 4 | React Router v7, form, REST | Route `/dossier/:id`, form state machine, CRUD Express 5 + Mongoose 8 | 7 |
| Lab 5 | Split Context, Reels 60fps, Change Streams, WebMCP | Store Split Context, Reels Handcam, petition `$inc` + change stream, WebMCP | 4, 8, 9, 11 |
| Lab 6 | TS strict, signed media, MCP v2, CI | Cloudinary signer, Man Dan FC tracker, MCP QA agent, GitHub Actions + Sentry | 6, 10, 12, 14 |

### Phân rã task (WBS)

| ID | Task | Yêu cầu (Slide) | File dự kiến | Cách kiểm chứng |
|---|---|---|---|---|
| P1 | Scaffold web + AGENTS.md capstone | 42–43 | `capstone/apps/web/*`, `capstone/AGENTS.md` | `npm run build` |
| P2 | App shell accessible + theme + router | 41 (Lab 1/3/4), 44 | `src/app/*`, `src/styles/*` | axe 0 vi phạm, Tab/Shift+Tab |
| P3 | Store Split Context + hooks + Zod | 41 (Lab 3/5), 42 | `src/state/*`, `src/hooks/*`, `src/types/*` | Vitest reducer/hook |
| P4 | API scaffold + Firebase guard | 42, 44 | `capstone/apps/api/*` | supertest 401 |
| P5 | Signed upload + Pusher | 42, 44 | `routes/media.ts`, `lib/pusher.ts` | test 400/401, 0 secret ở client |
| P6 | Dossier CRUD + form state machine | 41 (Lab 4) | `routes/dossiers.ts`, `pages/Dossier*` | Vitest + supertest |
| P7 | Petition `$inc` + change stream | 40, 42 | `routes/petitions.ts`, `lib/changeStream.ts` | test ký trùng, cập nhật live |
| P8 | Reels 60fps + Telemetry HUD | 40, 42 | `pages/Reels*`, `components/TelemetryHud*` | không layout shift, phím tắt |
| P9 | Man Dan FC Crisis Tracker | 40 | `pages/Tracker*`, `lib/streaks.ts` | Vitest chuỗi thua / áp chót |
| P10 | WebMCP + consent + llms.txt | 42, 44 | `src/webmcp/*`, `public/llms.txt` | tool ghi bắt buộc qua dialog |
| P11 | MCP Server v2 + ToolLoopAgent | 42, 44 | `capstone/packages/mcp-audit/*` | test giới hạn 15 bước + duyệt |
| P12 | Playwright a11y + flow suite | 43–44 | `capstone/tests/e2e/*` | `npx playwright test` |
| P13 | CI + Lighthouse + Sentry + deploy | 43–44 | `.github/workflows/s3t-pulse.yml` | run xanh, URL live |
| P14 | README + bằng chứng + AI audit | 44 | `capstone/README.md`, `docs/capstone/*` | đối chiếu rubric 4 × 25 điểm |

### Kế hoạch commit (15)

| # | Commit | Task |
|---|---|---|
| 1 | `docs(plan): decompose S3T Pulse mini project` | Kế hoạch |
| 2 | `chore(pulse-web): scaffold React 19 strict web app with router and tests` | P1 |
| 3 | `feat(pulse-web): accessible app shell with landmarks, container drawer and themes` | P2 |
| 4 | `feat(pulse-web): split context store, abortable data hooks and Zod contracts` | P3 |
| 5 | `chore(pulse-api): scaffold Express 5 API with Mongoose 8 and Firebase guard` | P4 |
| 6 | `feat(pulse-api): Cloudinary signed uploads with magic bytes and Pusher` | P5 |
| 7 | `feat(pulse): dossier routes with CRUD and form state machine` | P6 |
| 8 | `feat(pulse): atomic petition signatures streamed live via change streams` | P7 |
| 9 | `feat(pulse-web): 60fps handcam reels and recoil telemetry HUD` | P8 |
| 10 | `feat(pulse-web): Man Dan FC crisis tracker` | P9 |
| 11 | `feat(pulse-web): WebMCP tools behind user consent and llms.txt` | P10 |
| 12 | `feat(pulse-mcp): MCP server v2 QA agent with bounded loop and approval` | P11 |
| 13 | `test(pulse): Playwright accessibility and flow suite` | P12 |
| 14 | `ci(pulse): quality gates, Lighthouse, Sentry and staged deploy` | P13 |
| 15 | `docs(pulse): architecture, six-lab matrix, evidence and AI failure audit` | P14 |

### Rủi ro & quyết định

| Rủi ro | Quyết định |
|---|---|
| 15 commit cho phạm vi 6 lab | Tái dùng code đã kiểm chứng từ lab05 (WebMCP, Reels) và lab06 (Firebase, Cloudinary, tracker, MCP), chỉnh cho capstone, ghi nguồn |
| Change stream cần replica set | Dùng MongoDB Atlas (replica set sẵn); không có thì tắt bằng cờ và log rõ ràng |
| Reels giật / layout shift | Khung có tỉ lệ cố định, `IntersectionObserver` play/pause, `preload="metadata"`, không đổi kích thước khi tải |
| Agent tự ghi dữ liệu | WebMCP: mọi tool có tác dụng phụ phải qua `requestUserInteraction`; MCP: `toolApproval: 'user-approval'` + giới hạn 15 bước |
| Lộ secret (phạt −20) | Secret chỉ ở `.env` (gitignore) / GitHub & Railway secrets; client chỉ có biến `VITE_*` public |
| Nội dung liên quan người thật | Toàn bộ dữ liệu là mẫu hư cấu, trung lập |


### Kết quả thực hiện (2026-12-20)

| # | Commit thật | Hash | Task |
|---|---|---|---|
| 1 | docs(plan): decompose S3T Pulse mini project | `2c09972` | Kế hoạch ✅ |
| 2 | chore(pulse-web): scaffold React 19 strict web app with router and tests | `6b493e2` | P1 ✅ |
| 3 | feat(pulse-web): accessible app shell with landmarks, container drawer and themes | `074015e` | P2 ✅ |
| 4 | feat(pulse-web): split context store, abortable data hooks and Zod contracts | `0b35495` | P3 ✅ |
| 5 | chore(pulse-api): scaffold Express 5 API with Mongoose 8 and Firebase guard | `9f90869` | P4 ✅ |
| 6 | feat(pulse-api): Cloudinary signed uploads with magic bytes and Pusher | `72035f4` | P5 ✅ |
| 7 | feat(pulse): dossier routes with CRUD and form state machine | `ed0313d` | P6 ✅ |
| 8 | feat(pulse): atomic petition signatures streamed live via change streams | `72f4f10` | P7 ✅ |
| 9 | feat(pulse-web): 60fps handcam reels and recoil telemetry HUD | `d86af6f` | P8 ✅ |
| 10 | feat(pulse-web): Man Dan FC crisis tracker | `4c11b91` | P9 ✅ |
| 11 | feat(pulse-web): WebMCP tools behind user consent and llms.txt | `b5c4bd5` | P10 ✅ |
| 12 | feat(pulse-mcp): MCP server v2 QA agent with bounded loop and approval | `beec9f0` | P11 ✅ |
| 13 | test(pulse): Playwright accessibility and flow suite | `17d6eaf` | P12 ✅ |
| 14 | ci(pulse): quality gates, Lighthouse, Sentry and staged deploy | `65b9dbb` | P13 ✅ |
| 14b | fix(pulse-web): build WebMCP tools without reading refs during render | `d4f77c1` | Sửa lỗi CI bắt được (AI audit #69) |
| 15 | docs(pulse): architecture, six-lab matrix, evidence and AI failure audit | commit này | P14 ✅ |

**Tiêu chí hoàn thành**
- [x] Live: https://s3t-pulse.vercel.app, `/api/health` 200 qua rewrite Vercel → Railway → Atlas
- [x] CI 5 giai đoạn xanh: quality (3 package) → e2e + Lighthouse ≥ 95 → deploy → smoke
- [x] axe 0 vi phạm WCAG 2.2 AA ở 7 trang × 2 theme; Reflow 320px
- [x] WebMCP: tool ghi chỉ chạy sau khi người dùng bấm thật; MCP agent: `isStepCount(15)` + `toolApproval`
- [x] 0 secret trong repo; secret server ở Railway/GitHub; client chỉ `VITE_*` public
- [x] 9 lỗi AI ghi vào `AI_FAILURE_AUDIT.md` (Entry #65–#73)

**Lệch so với kế hoạch:** thêm 1 commit sửa (`d4f77c1`) vì CI bắt lỗi lint — tổng 16 commit. Thay MongoDB local bằng Atlas M0 (Singapore) từ commit 8 để có replica set cho change stream.