# TASK_DECOMPOSITION.md — Lab 6

Phân rã từng exercise thành task nhỏ **trước khi viết code**; mỗi nhóm task ứng với một atomic commit.
Luật commit: Exercise 0.1–0.2 tối đa 5 commit; từ Exercise 1.1 trở đi tối đa **3 commit/exercise**.
Từ Exercise 1.2: commit 1 luôn là bản phân rã (kế hoạch), commit cuối đánh dấu kết quả kiểm chứng.

## Tổng quan

| # | Exercise | Thư mục chính | Trạng thái |
|---|---|---|---|
| 0.1 | React 19 createRoot, TS Strict & Auth Hygiene | `apps/web` | ✅ Hoàn thành (5 commit) |
| 0.2 | Native FormData, Stable Keys & Delta Feed Sync | `apps/web` | ✅ Hoàn thành (5 commit) |
| 1.1 | Replacing Legacy GridFS with Presigned Storage | `docs/`, `apps/web` | ✅ Hoàn thành (3 commit) |
| 1.2 | Express 5 Signing API & Multer v2.5 Security | `apps/api` | ⏳ Đang làm |
| 2.1 | Custom MCP Server (v2 SDK) | `packages/mcp-audit-server` | Chưa |
| 2.2 | ToolLoopAgent, Playwright MCP & DevTools MCP | `packages/mcp-audit-server` | Chưa |
| 3.1 | AGENTS.md Standard & Verification CI Gates | `AGENTS.md`, `.github/workflows` | Chưa |
| 3.2 | Job-Winning Web Developer Skills in 2026 | `docs/` | Chưa |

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

**Mục tiêu:** Loại bỏ GridFS; thiết kế và hiện thực phía client của kiến trúc direct upload 3 bước lên Cloudinary (Signed Upload). Phía server (ký + lưu metadata) làm ở Exercise 1.2.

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
- [ ] Chạy end-to-end với server thật → kiểm chứng ở Exercise 1.2

---

## Exercise 1.2 — Express 5 Signing API & Multer v2.5 Security ⏳

**Mục tiêu:** Dựng `apps/api` (Express 5 + Mongoose 8 + TypeScript strict) phục vụ bước 1 và bước 3 của kiến trúc direct upload; chặn upload tuỳ ý, DoS và các lỗi legacy của Mongoose.

### Phân rã task (WBS)

| ID | Task | Yêu cầu slide (Slide 11, 12, 25, 30) | File dự kiến | Cách kiểm chứng |
|---|---|---|---|---|
| T1 | Validate env server bằng Zod; secret chỉ nằm ở `apps/api/.env`, service account để ngoài repo | Zero Bundle Leaks, Secret isolation | `src/env.ts`, `.env.example` | Server không khởi động nếu thiếu biến; `git ls-files` không có `.env` |
| T2 | Mongoose 8 `Post` schema: `authorUid`, `username`, `caption`, `mediaUrl`, `timestamps: true`, index `{ createdAt: -1 }` + `{ authorUid: 1, createdAt: -1 }`; `mongoose.connect(uri)` không flag cũ, không callback | Robust Schema Definition, Eliminate Legacy Patterns | `src/models/Post.ts`, `src/server.ts` | Compass → tab Indexes thấy 2 index |
| T3 | Firebase Admin Bearer guard: thiếu/sai token → 401 | Authorization Protection | `src/middleware/auth.ts`, `src/lib/firebaseAdmin.ts` | Test 401 (thiếu token, token giả) |
| T4 | `POST /api/v2/media/sign`: Zod (MIME ∈ jpeg/png/webp, size ≤ 5MB → 400); ký `{ folder, timestamp, allowed_formats }` bằng `api_sign_request`; không trả secret | Secure Signing Endpoint, Short-Lived Scoping, Rejection of Oversized Payloads | `src/routes/media.ts`, `src/lib/cloudinary.ts`, `src/lib/schemas.ts` | Test 400/400/200; response không chứa secret |
| T5 | `POST /api/v2/media/avatar`: Multer ≥ 2.3.0 (dùng 2.5) memory storage, `limits.fileSize` 5MB, `fileFilter` đồng bộ, kiểm tra magic bytes JPEG/PNG/WebP | Multer Vulnerability Patching, Ingestion Hardening, Challenge A | `src/routes/media.ts`, `src/lib/magicBytes.ts` | Test file `.exe` đổi tên `.jpg` → 400; file > 5MB → `LIMIT_FILE_SIZE` |
| T6 | `GET /api/v2/posts` (sort `createdAt: -1`, `limit(20)`, `lean()`); `POST /api/v2/posts` chỉ nhận JSON `{ caption, mediaUrl }`, `mediaUrl` phải thuộc folder Cloudinary của mình; trigger Pusher `posts/inserted` | State Persistence, Delta real-time | `src/routes/posts.ts`, `src/lib/pusher.ts` | Test 401/400; E2E card hiện qua Pusher |
| T7 | Express 5 native async error: không try/catch thủ công; error middleware map Zod → 400, Multer → 400, còn lại → 500 | Native Async Error Handling | `src/middleware/errorHandler.ts`, `src/app.ts` | Test các mã 400 đến từ lỗi throw trong async handler |
| T8 | Bind `127.0.0.1:5000`; `express.json({ limit: '10kb' })`; Vite proxy đổi sang `http://127.0.0.1:5000` | Local binding, chặn payload lớn | `src/server.ts`, `apps/web/vite.config.ts` | Web gọi `/api/health` qua proxy thành công |
| T9 | Vitest + Supertest: app tạo qua `createApp(deps)` để inject auth giả, không cần Firebase/Mongo thật | Bug-reproduction tests | `test/*.test.ts`, `vitest.config.ts` | `npm test` toàn bộ pass |
| T10 | Chạy E2E: đăng nhập → đăng ảnh → ảnh nằm trong Cloudinary `evidence-feed` → document trong MongoDB → card hiện qua Pusher ở tab thứ 2 | Code Contract Compliance (Slide 24–25, 30) | — | Checklist ở commit 3 |

### Kế hoạch commit (3)

| Commit | Task | Nội dung |
|---|---|---|
| 1 | — | Bản phân rã này (kế hoạch trước khi code) |
| 2 | T1–T9 | Toàn bộ code `apps/api` + test + sửa proxy `apps/web` |
| 3 | T10 | Kiểm chứng E2E, AI_FAILURE_AUDIT, đánh dấu ✅ |

### Rủi ro & quyết định

| Rủi ro | Quyết định |
|---|---|
| `npm audit` báo **critical** ở MongoDB driver 6.x (Mongoose 8 phụ thuộc `mongodb ~6.20`); bản vá chỉ có ở driver 7.x / Mongoose 9 | Giữ **Mongoose 8** theo rubric. Các advisory liên quan SRV redirect, OIDC và timeout; app chỉ dùng `mongodb://127.0.0.1` (không SRV, không OIDC, không public). Ghi rõ trong AI_FAILURE_AUDIT, lên Mongoose 9 khi deploy thật |
| MongoDB local chạy standalone → không có Change Streams | Trigger Pusher ngay sau `Post.create()` trong route |
| Trên Windows `localhost` có thể phân giải thành `::1` trong khi server bind `127.0.0.1` | Vite proxy trỏ thẳng `http://127.0.0.1:5000` |
| `displayName` có thể chưa nằm trong ID token ngay sau khi đăng ký | Server lấy `username` từ `adminAuth.getUser(uid).displayName` |

**Tiêu chí hoàn thành:**
- [ ] `npm run typecheck`, `npm run lint`, `npm test` pass ở `apps/api`; `apps/web` vẫn pass
- [ ] Thiếu/sai Bearer token → 401
- [ ] MIME sai hoặc > 5MB → 400 (cả `/sign` và `/avatar`)
- [ ] File thực thi giả dạng `.jpg` bị magic bytes chặn → 400
- [ ] Response `/sign` không chứa API secret; không có secret nào trong git
- [ ] MongoDB có 2 index; không có `useNewUrlParser` / `useUnifiedTopology` / callback
- [ ] E2E: ảnh lên Cloudinary, URL vào MongoDB, card hiện real-time ở tab khác