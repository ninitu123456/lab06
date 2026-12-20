# AI_FAILURE_AUDIT.md — Lab 6 (15% điểm)

Nhật ký các lỗi / hallucination thật do AI tạo ra trong Lab 6.
Chuẩn tham chiếu: Part 2, Slide 29 — Top 5 AI Hallucinations.

## Định dạng bắt buộc (post-mortem 4 phần)

| Trường | Nội dung |
|---|---|
| Ngày | YYYY-MM-DD |
| Exercise | Exercise áp dụng |
| Nhóm lỗi (Slide 29) | Storage / MCP Spec Drift / Unbounded Agent / Deprecated React Mounting / Loose API Mocking / Khác |
| (1) Prompt issued | Prompt hoặc ngữ cảnh đã đưa cho AI |
| (2) Faulty AI output | Đoạn code sai / API bịa |
| (3) Root cause | Vì sao LLM sai |
| (4) Verified manual fix | Code đã sửa + cách kiểm chứng |
| Commit fix | Hash commit |

---

## Nhật ký

### Entry #1 — Tooling drift: AI scaffold Vite với Oxlint thay vì ESLint

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-12 |
| Exercise | 0.1 — React 19 createRoot, TS Strict & Auth Hygiene |
| Nhóm lỗi (Slide 29) | Khác — Tooling / Spec drift |
| (1) Prompt issued | "Scaffold `apps/web` bằng Vite + React + TypeScript cho Lab 6, chạy non-interactive." |
| (2) Faulty AI output | `npm create vite@latest web -- --template react-ts --no-interactive` → sinh `package.json` với `"lint": "oxlint"` và `.oxlintrc.json`, không có ESLint. |
| (3) Root cause | `create-vite` bản mới đổi linter mặc định sang Oxlint. AI dựa vào hành vi mặc định của CLI mà không đối chiếu với đặc tả của lab: Slide 15 và Slide 32 yêu cầu CI chạy **ESLint** (`npm run lint`). Kết quả là lệnh "chạy được" nhưng sai hợp đồng. |
| (4) Verified manual fix | Scaffold lại với cờ tường minh: `npm create vite@latest web -- --template react-ts --eslint --no-devtools --no-immediate`. Kiểm chứng: `package.json` có `"lint": "eslint ."`, có `eslint.config.js`, `npm run lint` → 0 lỗi. |
| Commit fix | `8caf722` |

```diff
- npm create vite@latest web -- --template react-ts --no-interactive
+ npm create vite@latest web -- --template react-ts --eslint --no-devtools --no-immediate
```

### Entry #2 — setState đồng bộ trong useEffect gây render dây chuyền

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-12 |
| Exercise | 0.1 — React 19 createRoot, TS Strict & Auth Hygiene |
| Nhóm lỗi (Slide 29) | Khác — React effect anti-pattern |
| (1) Prompt issued | "Viết `AuthDialog` dùng native `<dialog>`, `useId`, form `onSubmit`, validate bằng Zod; reset lỗi mỗi khi đổi mode hoặc mở lại dialog." |
| (2) Faulty AI output | Reset state bằng một effect riêng (xem diff). Linter báo: `react(set-state-in-effect): Calling setState synchronously within an effect can trigger cascading renders`. |
| (3) Root cause | LLM học theo pattern cũ "đồng bộ state theo prop bằng useEffect". Thực tế effect chỉ dùng để đồng bộ với hệ thống **bên ngoài** React; reset state do một **sự kiện** (đóng dialog) gây ra thì phải làm ngay trong event handler. Gọi setState trong effect khiến component render 2 lần cho mỗi thay đổi, cùng nhóm lỗi với "keystroke auth storm" ở legacy p.5. |
| (4) Verified manual fix | Xoá effect, gom việc reset lỗi vào `handleClose()` và gọi nó ở nút Huỷ, sự kiện `onClose` của `<dialog>` (Esc) và sau khi submit thành công. Kiểm chứng: `npm run lint` → 0 warning; mở/đóng dialog bằng Huỷ, Esc và submit đều không còn lỗi cũ. |
| Commit fix | `59bc2bb` |

```diff
- useEffect(() => {
-   setFieldErrors({});
-   setFormError(null);
- }, [mode, open]);
+ const handleClose = () => {
+   setFieldErrors({});
+   setFormError(null);
+   onClose();
+ };
```

### Entry #3 — AI tự set Content-Type multipart, làm mất boundary

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-12 |
| Exercise | 0.2 — Native FormData, Stable Keys & Delta Feed Sync |
| Nhóm lỗi (Slide 29) | #4 — Deprecated React Mounting / Node `form-data` in browser |
| (1) Prompt issued | "Viết component React (TypeScript) cho form đăng bài gồm caption và ảnh, gửi lên server Express bằng FormData. Viết thêm feed hiển thị danh sách bài và cập nhật realtime bằng Pusher khi có bài mới." |
| (2) Faulty AI output | Xem đoạn code bên dưới. |
| (3) Root cause | LLM bắt chước code Node.js/axios cũ: ở Node phải tự ghép header multipart (package `form-data` cung cấp `getHeaders()`), nên model "nhớ" rằng phải set `Content-Type`. Trên trình duyệt, set tay `multipart/form-data` **không có** `boundary=...` khiến server (Multer) không tách được các part → lỗi `Boundary not found`. Còn import `form-data` vào Vite thì kéo module Node vào bundle browser. |
| (4) Verified manual fix | Dùng `new FormData(form)` gốc của trình duyệt và **không** truyền `Content-Type` để trình duyệt tự sinh boundary. Kiểm chứng: DevTools Network → request `POST /api/v2/posts` có `Content-Type: multipart/form-data; boundary=----WebKitFormBoundary…`; lệnh quét `'Content-Type':\s*'multipart'` và `from 'form-data'` trên `src/` → 0 kết quả. |
| Commit fix | `86703a4` |

```ts
// Faulty AI output (dán đúng đoạn AI đã sinh)
const formData = new FormData();
formData.append('caption', caption);
formData.append('image', file);
await fetch('/api/posts', {
  method: 'POST',
  headers: { 'Content-Type': 'multipart/form-data' }, // ❌ mất boundary
  body: formData,
});
```
```diff
- headers: { 'Content-Type': 'multipart/form-data' },
+ headers: { Authorization: `Bearer ${idToken}` }, // để trình duyệt tự set boundary
  body: formData,
```

### Entry #4 — AI refetch cả feed mỗi event Pusher và không teardown

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-12 |
| Exercise | 0.2 — Native FormData, Stable Keys & Delta Feed Sync |
| Nhóm lỗi (Slide 29) | Khác — Real-time sync anti-pattern (Challenge B, Slide 28) |
| (1) Prompt issued | Cùng prompt với Entry #3. |
| (2) Faulty AI output | Xem đoạn code bên dưới. |
| (3) Root cause | LLM tối ưu cho "chạy được ngay": event chỉ dùng như tín hiệu để gọi lại `GET /posts`, nên mỗi bài mới tốn 1 request kéo **toàn bộ** feed (N client × M event). Thiếu cleanup vì model không mô hình hoá vòng đời mount/unmount; React 19 StrictMode mount 2 lần trong dev nên sinh 2 subscription → listener chạy 2 lần, WebSocket rò rỉ. |
| (4) Verified manual fix | `useSocialFeed`: parse payload bằng `PostSchema.safeParse`, merge delta qua `setPosts(prev => mergePost(prev, doc))` (dedupe `_id`), cleanup `channel.unbind_all()` + `pusher.unsubscribe()` + `pusher.disconnect()`. Kiểm chứng: Vitest `mergePost` 4/4 pass (gồm case trùng `_id`); gửi cùng event 2 lần từ Pusher Debug Console → chỉ 1 card, không có request `/api/v2/posts` mới; reload nhiều lần → số connection không tăng. |
| Commit fix | `e1ce7af` |

```ts
// Faulty AI output (dán đúng đoạn AI đã sinh)
useEffect(() => {
  const pusher = new Pusher(PUSHER_KEY, { cluster: 'ap1' });
  const channel = pusher.subscribe('posts');
  channel.bind('inserted', () => {
    fetchPosts(); // ❌ refetch toàn bộ feed mỗi event
  });
  // ❌ không return cleanup
}, []);
```
```diff
- channel.bind('inserted', () => { fetchPosts(); });
+ channel.bind('inserted', (rawDoc: unknown) => {
+   const parsed = PostSchema.safeParse(rawDoc);
+   if (!parsed.success) return;
+   setPosts((prev) => mergePost(prev, parsed.data));
+ });
+ return () => {
+   channel.unbind_all();
+   pusher.unsubscribe('posts');
+   pusher.disconnect();
+ };
```


### Entry #5 — AI lưu ảnh vào MongoDB bằng GridFS

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-13 |
| Exercise | 1.1 — Replacing Legacy GridFS with Presigned Storage |
| Nhóm lỗi (Slide 29) | #1 — Storage Architecture |
| (1) Prompt issued | "Viết backend Express + Mongoose cho phép user upload ảnh và lưu ảnh vào MongoDB, kèm route để lấy ảnh ra hiển thị." |
| (2) Faulty AI output | Xem đoạn code bên dưới. |
| (3) Root cause | Dữ liệu huấn luyện chứa rất nhiều tutorial 2017–2021 (MERN clone Instagram) dùng `gridfs-stream`/`multer-gridfs-storage`. LLM chiều theo câu chữ của prompt ("lưu vào MongoDB") thay vì phản biện kiến trúc; nó không biết `gridfs-stream` đã bị bỏ rơi và hỏng trên MongoDB Driver v6, cũng không cân nhắc chuyện chunk 255KB làm bão hoà connection pool hay việc thiếu CDN. |
| (4) Verified manual fix | Áp dụng kiến trúc direct upload 3 bước (`docs/exercise-1.1-storage-architecture.md`): xin chữ ký → upload thẳng lên Cloudinary → lưu `{ caption, mediaUrl }`. Kiểm chứng: quét `gridfs` trên `src/` và `dist/` → 0 kết quả; Vitest `requestUploadSignature` gửi đi chỉ có `{ mimeType, size }`, không có binary. |
| Commit fix | `517cb9a` |

```js
// Faulty AI output (dán đúng đoạn AI đã sinh)
const Grid = require('gridfs-stream');
const { GridFsStorage } = require('multer-gridfs-storage');
const storage = new GridFsStorage({ url: mongoURI, file: (req, file) => ({ bucketName: 'uploads' }) });
const upload = multer({ storage }); // ❌ binary đi qua Express rồi nhét vào MongoDB
```

### Entry #6 — AI mock fetch thiếu `ok`/`status`, không test nhánh lỗi

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-13 |
| Exercise | 1.1 — Replacing Legacy GridFS with Presigned Storage |
| Nhóm lỗi (Slide 29) | #5 — Loose API Mocking |
| (1) Prompt issued | "Viết unit test Vitest cho hàm sau: async function requestUploadSignature(file, idToken) { const res = await fetch('/api/v2/media/sign', {...}); return res.json(); }" |
| (2) Faulty AI output | Xem đoạn code bên dưới. |
| (3) Root cause | LLM chỉ tối ưu cho "test xanh": nó mock đúng phần mà happy path dùng tới (`json()`). Vì object mock không có `ok`, một hàm thiếu kiểm tra `res.ok` vẫn pass, nên test không bắt được bug thật (401/500 vẫn bị đọc như dữ liệu hợp lệ). AI cũng sinh luôn hàm gốc thiếu `if (!res.ok)`, nên test và code cùng sai theo một kiểu. |
| (4) Verified manual fix | Hàm thêm `if (!res.ok) throw new UploadError(..., res.status)` và validate response bằng `SignResponseSchema`. Test dùng `new Response(body, { status })` thật, có case 401 (kỳ vọng `status: 401`), case payload sai schema, và case MIME bị chặn trước khi gọi mạng. Kiểm chứng: `npm test` → 10/10 pass. Thử xoá dòng `if (!res.ok)` thì test 401 fail, chứng tỏ test bắt được bug. |
| Commit fix | `517cb9a` |

```ts
// Faulty AI output (dán đúng đoạn AI đã sinh)
global.fetch = vi.fn(() =>
  Promise.resolve({ json: () => Promise.resolve({ signature: 'abc' }) }), // ❌ thiếu ok/status
) as any;

it('returns signature', async () => {
  const data = await requestUploadSignature(file, 'token');
  expect(data.signature).toBe('abc'); // ❌ không có test 401/500
});
```


### Entry #7 — Stack được chỉ định (Mongoose 8) kéo theo lỗ hổng critical

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-13 |
| Exercise | 1.2 — Express 5 Signing API & Multer v2.5 Security |
| Nhóm lỗi (Slide 29) | Khác — Dependency / supply-chain drift |
| (1) Prompt issued | "Dựng apps/api với Express 5 + Mongoose 8 theo Slide 11 và Slide 25." |
| (2) Faulty AI output | `npm install express@5 mongoose@8 ...` được đề xuất như một lệnh "an toàn", không kèm bước `npm audit`. Thực tế `npm audit` báo **2 critical** (`mongodb` driver 6.x: GHSA-qmhq-mh7j-xr7c, GHSA-77w5-j825-v4qm, GHSA-c5cf-gf4q-92vj), và cách sửa duy nhất là `npm audit fix --force` → Mongoose 9 (breaking). |
| (3) Root cause | LLM chọn version theo đặc tả và theo dữ liệu huấn luyện, không theo trạng thái hiện tại của registry. Mongoose 8 pin cứng `mongodb ~6.20`, trong khi bản vá chỉ có ở driver 7.x. AI có xu hướng coi "đúng version theo đề bài" là đủ, bỏ qua bước kiểm chứng supply-chain. |
| (4) Verified manual fix | Chạy `npm audit` ngay sau khi cài; ghi quyết định vào bảng "Rủi ro & quyết định" của TASK_DECOMPOSITION: giữ Mongoose 8 theo rubric; chỉ kết nối `mongodb://127.0.0.1` (không SRV, không OIDC, không lộ ra ngoài); API bind `127.0.0.1`; **không** chạy `audit fix --force`; nâng lên Mongoose 9 khi deploy thật. Kiểm chứng: `npm ls mongoose` → 8.x; grep `mongodb+srv` trong `.env.example` → 0 kết quả. |
| Commit fix | `ebebaf2` |

### Entry #8 — Vite proxy trỏ `localhost` → ECONNREFUSED trên Windows

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-13 |
| Exercise | 1.2 — Express 5 Signing API & Multer v2.5 Security (lỗi từ Exercise 0.2) |
| Nhóm lỗi (Slide 29) | Khác — Network / environment assumption |
| (1) Prompt issued | "Cấu hình Vite proxy /api sang Express ở cổng 5000." (Exercise 0.2), sau đó "API phải bind 127.0.0.1 theo Slide 13." (Exercise 1.2) |
| (2) Faulty AI output | `proxy: { '/api': 'http://localhost:5000' }` kết hợp với `app.listen(5000, '127.0.0.1')`. |
| (3) Root cause | AI coi `localhost` và `127.0.0.1` là một. Từ Node 17, DNS lookup không còn ưu tiên IPv4; trên Windows `localhost` thường phân giải thành `::1` (IPv6) trước, trong khi server chỉ nghe trên IPv4 `127.0.0.1` → proxy báo `ECONNREFUSED ::1:5000`. Hai câu trả lời ở hai exercise khác nhau mâu thuẫn nhau, và AI không đối chiếu lại câu trả lời trước. |
| (4) Verified manual fix | Đổi proxy thành `http://127.0.0.1:5000`, kèm comment giải thích. Kiểm chứng: web gọi `GET /api/v2/posts` qua proxy → 200; E2E đăng bài thành công. |
| Commit fix | `ebebaf2` |

```diff
  proxy: {
-   '/api': 'http://localhost:5000',
+   '/api': 'http://127.0.0.1:5000',
  },
```

### Entry #9 — `mongoose.connect` treo 30 giây khi MongoDB chưa chạy

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-13 |
| Exercise | 1.2 — Express 5 Signing API & Multer v2.5 Security |
| Nhóm lỗi (Slide 29) | Khác — Missing failure-path handling |
| (1) Prompt issued | "Viết src/server.ts kết nối MongoDB bằng Mongoose 8 (không dùng flag cũ, không callback)." |
| (2) Faulty AI output | `await mongoose.connect(env.MONGODB_URI);`. Khi chạy thử lúc MongoDB tắt, process **im lặng hoàn toàn** trong khoảng 30 giây (mặc định `serverSelectionTimeoutMS = 30000`) rồi mới crash, người chạy tưởng server bị treo. |
| (3) Root cause | AI chỉ tối ưu cho happy path ("bỏ flag cũ là xong"), không kiểm tra hành vi khi phụ thuộc bên ngoài không sẵn sàng. Timeout mặc định của driver phù hợp với cluster production, không phù hợp với vòng lặp dev local. |
| (4) Verified manual fix | `mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 })`. Kiểm chứng: tắt MongoDB rồi chạy `npm run dev` → sau khoảng 5 giây in `MongooseServerSelectionError: connect ECONNREFUSED 127.0.0.1:27017`; bật MongoDB → in `[api] MongoDB connected`. |
| Commit fix | `ebebaf2` |

```diff
- await mongoose.connect(env.MONGODB_URI);
+ await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
```


### Entry #10 — Test kỷ luật stdio quá yếu: stdout bị ghi rác mà test vẫn xanh

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-13 |
| Exercise | 2.1 — Custom MCP Server (v2 SDK) |
| Nhóm lỗi (Slide 29) | #5 — Loose API Mocking / test không bắt được bug |
| (1) Prompt issued | "Viết test chứng minh MCP stdio server chỉ ghi JSON-RPC ra stdout, log ra stderr." |
| (2) Faulty AI output | Test chỉ kết nối `StdioClientTransport` rồi gọi `listTools()`. Khi cố tình thêm `process.stdout.write('DEBUG scanning...\n')` vào `src/stdio.ts`, test **vẫn pass**. |
| (3) Root cause | AI kiểm tra **hệ quả gián tiếp** ("client vẫn chạy được") thay vì **bất biến cần chứng minh** ("stdout không có gì ngoài JSON-RPC"). Bộ đọc của SDK bỏ qua dòng không phải JSON, nên rác trên stdout không làm client lỗi trong tình huống test, nhưng sẽ làm hỏng host khắt khe hơn. Test như vậy là "test xanh giả". |
| (4) Verified manual fix | Thêm test spawn process con, chờ dòng `stdio transport ready` trên **stderr**, rồi assert `stdout === ''`. Kiểm chứng bug-first: cài lại dòng `process.stdout.write('DEBUG...')` → test **fail** với `expected 'DEBUG scanning...\n' to be ''`; gỡ ra → pass. Thêm ESLint `no-console` (chỉ cho `console.error`). |
| Commit fix | `695839e` |

### Entry #11 — Scanner WCAG báo nhầm code mẫu nằm trong comment JSX

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-13 |
| Exercise | 2.1 — Custom MCP Server (v2 SDK) |
| Nhóm lỗi (Slide 29) | Khác — Static analysis false positive |
| (1) Prompt issued | "Viết scanner regex tìm `<div onClick>` và `<button>` thiếu `type` trong file .tsx." |
| (2) Faulty AI output | Chạy trên `apps/web/src` báo 2 lỗi giả ở `components/PostCard.tsx` dòng 27–28, chính là comment `{/* Legacy: <div className="post__option" onClick=...> ... Modern: <button> thật ... */}`. |
| (3) Root cause | Regex chạy trên **văn bản thô**, không phân biệt code với comment. AI viết pattern cho trường hợp "code thật" mà không thử trên codebase thật, nơi comment giải thích legacy rất phổ biến. Đây là giới hạn cố hữu của regex so với AST. |
| (4) Verified manual fix | Thêm `stripComments()`: thay mọi ký tự trong `/* */`, `{/* */}`, `//` bằng khoảng trắng nhưng **giữ ký tự xuống dòng**, để số dòng báo cáo vẫn đúng. Test mới: comment chứa `<div onClick>` không bị báo, còn `<span onClick>` ở dòng 4 vẫn bị báo đúng dòng. Quét lại `apps/web/src` → 0 vi phạm. |
| Commit fix | `695839e` |

### Entry #12 — Scanner secret tự báo động chính các file test của nó

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-13 |
| Exercise | 2.1 — Custom MCP Server (v2 SDK) |
| Nhóm lỗi (Slide 29) | Khác — Static analysis false positive |
| (1) Prompt issued | "Thêm test cho `check_env_leaks` với secret giả." |
| (2) Faulty AI output | Test ghi `api_secret: '<secret giả>'` vào file `.test.ts`. Khi quét cả repo (`dir: ../..`), tool báo `hardcoded-secret` ngay trong `packages/mcp-audit-server/test/*.test.ts`, khiến repo không bao giờ "clean" được. |
| (3) Root cause | AI viết test và scanner như hai phần độc lập, không nghĩ tới việc scanner sẽ chạy trên chính repo chứa test. Thêm nữa, secret giả viết nguyên chuỗi trong source còn có thể kích hoạt GitHub secret scanning. |
| (4) Verified manual fix | (a) Secret giả được **ghép chuỗi lúc chạy** (`['not','a','real',...].join('-')`) và chỉ ghi vào thư mục tạm `mkdtemp`; (b) scanner bỏ qua file `*.test.*` / `*.spec.*`, có test riêng cho hành vi này. Kiểm chứng: `requests/04-env-repo.json` (quét toàn repo) → `"clean":true`. |
| Commit fix | `695839e` |

### Entry #13 — Regex cắt thẻ JSX tại dấu `>` của arrow function → bỏ sót lỗi

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-13 |
| Exercise | 2.1 — Custom MCP Server (v2 SDK) |
| Nhóm lỗi (Slide 29) | Khác — Static analysis false negative |
| (1) Prompt issued | Cùng prompt với Entry #11. |
| (2) Faulty AI output | Pattern `/<button\b([^>]*)>([\s\S]*?)<\/button>/g`. Với lỗi cài có chủ đích `<button onClick={() => alert('close')}><svg /></button>`, phần `[^>]*` dừng ở dấu `>` của `=>`, nên `attrs` = `onClick={() =` và `children` bắt đầu bằng ` alert(...)}`. Children vì vậy "có chữ cái", và lỗi **nút icon thiếu `aria-label` bị bỏ sót**. |
| (3) Root cause | AI dùng idiom HTML `[^>]*` cho JSX, nhưng thuộc tính JSX là biểu thức JavaScript, có thể chứa `>` (arrow function, so sánh). Test ban đầu chỉ dùng `onClick={close}` (không có `=>`), nên không lộ bug; chỉ phát hiện được khi kiểm chứng bằng lỗi cài có chủ đích giống code thật. |
| (4) Verified manual fix | Pattern thuộc tính mới cho phép khối `{...}` lồng nhau: ``ATTRS = (?:[^>{}]\|\{(?:[^{}]\|\{[^{}]*\})*\})*``, dùng chung cho `<button>` và `<div onClick>`. Test mới với `onMouseEnter={() => hover()} onClick={() => like()}` và `onClick={() => close({ force: true })}` → đủ 3 vi phạm, đúng dòng. Kiểm chứng: `npm test` 18/18; lỗi cài có chủ đích → `"violationCount":3`. |
| Commit fix | `c1a9d4e` (cùng commit với entry này) |

### Entry #14 — `require.resolve('@playwright/mcp/cli.js')` bị chặn bởi `exports`

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-13 |
| Exercise | 2.2 — ToolLoopAgent, Playwright MCP & DevTools MCP |
| Nhóm lỗi (Slide 29) | Khác — Package resolution hallucination |
| (1) Prompt issued | "Khởi động Playwright MCP bằng `node <cli.js>` (không dùng `npx`) để chạy được trên Windows." |
| (2) Faulty AI output | `const playwrightCli = require.resolve('@playwright/mcp/cli.js');` → khi chạy test: `Error: Package subpath './cli.js' is not defined by "exports" in node_modules/@playwright/mcp/package.json`. Bản đầu cho DevTools MCP cũng hardcode đường dẫn nội bộ `chrome-devtools-mcp/out/Default/gen/src/bin/...`. |
| (3) Root cause | AI coi đường dẫn file trong package là "public API". Từ khi Node hỗ trợ trường `exports`, package chỉ cho import những subpath được khai báo (`@playwright/mcp` chỉ export `.` và `./package.json`). Đường dẫn nội bộ còn có thể đổi giữa các phiên bản. |
| (4) Verified manual fix | Thêm `resolveBin(pkg, bin)`: resolve `${pkg}/package.json` (luôn được export), đọc trường `bin`, rồi ghép đường dẫn. Dùng cho cả `@playwright/mcp` (`playwright-mcp`) và `chrome-devtools-mcp`. Kiểm chứng: test tích hợp kết nối được Playwright MCP và gọi `browser_snapshot` → pass. |
| Commit fix | `8b90030` |

```diff
- const playwrightCli = require.resolve('@playwright/mcp/cli.js');
+ const playwrightCli = resolveBin('@playwright/mcp', 'playwright-mcp');
```

### Entry #15 — Giả định môi trường desktop: Chrome không chạy được bằng root trong container/CI

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-13 |
| Exercise | 2.2 — ToolLoopAgent, Playwright MCP & DevTools MCP |
| Nhóm lỗi (Slide 29) | Khác — Environment assumption |
| (1) Prompt issued | "Viết test tích hợp: agent dùng Playwright MCP mở trang và gọi `browser_snapshot`." |
| (2) Faulty AI output | Spawn Playwright MCP với `--headless --isolated`, không xét môi trường. Trong container chạy bằng root, tool trả `isError: true`: `Running as root without --no-sandbox is not supported`, và test fail. |
| (3) Root cause | AI viết theo môi trường dev desktop (user thường, có sandbox). Container và một số CI chạy bằng root, nên Chrome từ chối khởi động nếu còn sandbox. Ngược lại, tắt sandbox mặc định ở mọi nơi lại làm giảm bảo mật trên máy dev, khi agent đọc nội dung web không tin cậy. |
| (4) Verified manual fix | Chỉ thêm `--no-sandbox` khi `MCP_BROWSER_NO_SANDBOX=true` (đặt riêng trong container/CI); máy dev mặc định giữ sandbox. Ghi vào `.env.example`. Kiểm chứng: container + cờ → test pass; Windows (không cờ) → test pass. |
| Commit fix | `8b90030` |

### Entry #16 — CLI crash `ERR_USE_AFTER_CLOSE` khi stdin là pipe

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-13 |
| Exercise | 2.2 — ToolLoopAgent, Playwright MCP & DevTools MCP |
| Nhóm lỗi (Slide 29) | Khác — I/O handling (happy-path only) |
| (1) Prompt issued | "Viết CLI cho agent: với mỗi yêu cầu duyệt applyPatch, hỏi người dùng (y/N)." |
| (2) Faulty AI output | `const rl = createInterface({ input: stdin, output: stdout }); ... await rl.question('Duyệt patch này? (y/N) ')`. Khi chạy `printf 'n\n…' \| npm run qa`, các dòng trả lời tới TRƯỚC câu hỏi, readline tiêu thụ chúng và gặp EOF rồi tự đóng; tới lúc hỏi thì crash `ERR_USE_AFTER_CLOSE: readline was closed`. Tái hiện độc lập: `rl.question` trên `Readable.from(['n\ny\n'])` → `ERR_USE_AFTER_CLOSE`. |
| (3) Root cause | AI chỉ nghĩ tới tình huống người gõ tay trong terminal (TTY), nơi câu trả lời luôn tới SAU câu hỏi. `rl.question()` không xếp hàng các dòng tới trước, nên chạy tự động (pipe, CI, script) đều hỏng. AI không viết test cho đường nhập liệu này. |
| (4) Verified manual fix | `src/cli.ts`: `createLineAsker` dùng async iterator của readline (các dòng tới trước được xếp hàng); hết input thì trả `''`, tức mặc định là TỪ CHỐI (an toàn). Test `test/cli.test.ts`: (1) hai dòng tới trước câu hỏi vẫn đọc đúng thứ tự `n`, `y`; (2) EOF → `''`, không crash. Chạy thật `printf 'n\n…' \| npm run qa` hoạt động (docs/evidence/2.2-qa-agent/exercise-2.2-qa-run.md). |
| Commit fix | Commit `fix(agent): ...` của Exercise 2.2 (cùng commit với entry này) |

### Entry #17 — Gemini đề xuất patch làm hỏng JSX, `applyPatch` không chặn

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-13 |
| Exercise | 2.2 — ToolLoopAgent, Playwright MCP & DevTools MCP |
| Nhóm lỗi (Slide 29) | Khác — Unsafe autonomous code edit |
| (1) Prompt issued | QA_INSTRUCTIONS bản đầu: "For each fixable accessibility finding, propose ONE minimal applyPatch call (exact search/replace)." + file cài lỗi `ShareButton.tsx` có `<div className="share" onClick={onShare}>…</div>`. |
| (2) Faulty AI output | Gemini gọi `applyPatch` với `search: <div className="share" onClick={onShare}>` → `replace: <button type="button" className="share" onClick={onShare}>`, tức chỉ thay thẻ mở và để nguyên `</div>`. Nếu được duyệt, file sẽ sai cú pháp JSX. Tool `applyPatch` bản đầu chỉ kiểm tra "search xuất hiện đúng 1 lần", nên sẽ ghi file hỏng xuống đĩa. |
| (3) Root cause | (a) LLM sửa theo "dòng" chứ không theo cây cú pháp; yêu cầu "minimal patch" càng đẩy nó tới việc chỉ thay một dòng. (b) Phía mình (AI viết tool) giả định "người duyệt sẽ tự phát hiện", tức là đặt toàn bộ an toàn lên con người, trong khi diff một dòng trông rất hợp lý. |
| (4) Verified manual fix | `previewPatch()` chạy `ts.transpileModule` trên nội dung SAU patch; có lỗi cú pháp thì `Refused: patch would break ...` và KHÔNG ghi file; thông báo lỗi hướng dẫn model gửi lại cả phần tử. Instructions đổi thành "search/replace must contain the WHOLE JSX element". Test: patch chỉ thay thẻ mở → bị từ chối, file giữ nguyên; patch cả phần tử → được ghi. Bug-first: tắt guard → test fail. |
| Commit fix | Commit `fix(agent): ...` của Exercise 2.2 (cùng commit với entry này) |

### Entry #18 — Gemini mô tả patch bằng JSON trong báo cáo thay vì gọi tool; không có bằng chứng tool đã gọi

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-13 |
| Exercise | 2.2 — ToolLoopAgent, Playwright MCP & DevTools MCP |
| Nhóm lỗi (Slide 29) | Khác — Tool-use failure / missing observability |
| (1) Prompt issued | Như Entry #17. |
| (2) Faulty AI output | Lần chạy đầu: agent gọi `check_env_leaks`, `audit_wcag_buttons`, tìm đúng lỗi `clickable-non-button`, nhưng kết thúc (`finish=stop`) bằng cách viết patch dạng JSON trong báo cáo, KHÔNG gọi `applyPatch`, nên không có yêu cầu duyệt nào. Ngoài ra CLI không in tool đã gọi, nên không chứng minh được agent có dùng `browser_snapshot`. |
| (3) Root cause | Chữ "propose" trong instructions bị model hiểu là "viết đề xuất" thay vì "gọi tool". Phía CLI (AI viết) chỉ in kết quả cuối, không có log từng bước, nên không kiểm chứng được hành vi agent; đây là lỗ hổng observability. |
| (4) Verified manual fix | Instructions: "CALL the applyPatch tool (do not just describe the patch in text)". `run.ts` thêm `onStepEnd` in `[qa-agent] step N: <tool names>`. Kiểm chứng: log trong docs/evidence/2.2-qa-agent/exercise-2.2-qa-run.md cho thấy các bước gọi `browser_snapshot` và `applyPatch`. |
| Commit fix | Commit `fix(agent): ...` của Exercise 2.2 (cùng commit với entry này) |

### Entry #19 — Dùng `result.response.messages` (chỉ bước cuối) làm lịch sử hội thoại → `AI_MissingToolResultsError`

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-13 |
| Exercise | 2.2 — ToolLoopAgent, Playwright MCP & DevTools MCP |
| Nhóm lỗi (Slide 29) | Khác — SDK API drift / sai ngữ nghĩa API |
| (1) Prompt issued | "Viết vòng lặp CLI: gọi agent.generate, nếu có yêu cầu duyệt thì hỏi người dùng rồi gửi tool-approval-response và gọi tiếp." |
| (2) Faulty AI output | `messages.push(...result.response.messages);`. Chạy thật: duyệt `y` ở vòng 1 → vòng 2 đề xuất lại → duyệt `y` → crash `AI_MissingToolResultsError: Tool result is missing for tool call call_…`. Tái hiện bằng model giả: một lần chạy 3 bước thì `response.messages.length = 1` nhưng `responseMessages.length = 5`. |
| (3) Root cause | Ở các bản AI SDK cũ, `response.messages` gom mọi bước; ở AI SDK v7 nó chỉ là message của BƯỚC CUỐI, còn toàn bộ (gồm cả kết quả tool chạy sau khi được duyệt, nằm trong `initialResponseMessages`) nằm ở `result.responseMessages`. AI dùng ngữ nghĩa của API cũ. Test cũ chỉ có 1 bước và 1 vòng duyệt nên không lộ. |
| (4) Verified manual fix | `messages.push(...result.responseMessages)`. Test hồi quy "multi-round approvals" (2 vòng duyệt, 2 file) → pass. Bug-first: đổi lại `response.messages` → test fail với `AI_MissingToolResultsError`. Chạy thật vòng duyệt không còn crash (docs/evidence). |
| Commit fix | Commit `fix(agent): ...` của Exercise 2.2 (cùng commit với entry này) |

### Entry #20 — Gemini gửi đường dẫn tính từ gốc repo / bịa đường dẫn cho `applyPatch`

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-13 |
| Exercise | 2.2 — ToolLoopAgent, Playwright MCP & DevTools MCP |
| Nhóm lỗi (Slide 29) | Khác — Hallucinated path / ambiguous tool contract |
| (1) Prompt issued | Prompt CLI chỉ đưa đường dẫn tuyệt đối của frontend src; tool mô tả `file` là "relative to the patch root". |
| (2) Faulty AI output | Lần duyệt: `file: apps/web/src/__qa_demo__/ShareButton.tsx` (tính từ gốc repo, bị ghép thêm vào PATCH_ROOT → file không tồn tại). Lần từ chối: `file: components/ShareButton.tsx` (bịa). Tool lỗi nhưng CLI không in lỗi, nên agent đề xuất lại y nguyên. |
| (3) Root cause | Hợp đồng tool mơ hồ: "patch root" không được nêu rõ là thư mục nào trong prompt; model đoán theo cấu trúc repo thường gặp. Thông báo lỗi ENOENT thô không giúp model tự sửa, và không có log để con người thấy. |
| (4) Verified manual fix | Prompt + instructions: "`file` RELATIVE to the frontend src directory, reuse the exact `file` value from audit_wcag_buttons". `previewPatch` bắt ENOENT → `Refused: file not found ... must be relative to the patch root (<đường dẫn>)`. CLI in mọi kết quả/lỗi tool (✓/✗/⊘). Test "applyPatch path errors" pass. Chạy thật: xem docs/evidence. |
| Commit fix | Commit `fix(agent): ...` của Exercise 2.2 (cùng commit với entry này) |

### Entry #21 — Fixture cô lập mạng của Playwright không `auto` → test không khai báo fixture gọi API thật

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-13 |
| Exercise | 3.1 — AGENTS.md Standard & Verification CI Gates |
| Nhóm lỗi (Slide 29) | #5 — Loose API Mocking (biến thể E2E) |
| (1) Prompt issued | "Viết Playwright E2E cho feed; mock /api/v2/posts, chặn Cloudinary và Pusher." |
| (2) Faulty AI output | Gắn `isolateNetwork(page)` vào fixture `consoleErrors`. Test "like/verify toggles" và "axe home feed" không khai báo `consoleErrors`, nên KHÔNG được mock: trang hiện "Chưa kết nối được API", không có card nào, và 2/5 test fail (`getByRole('button', { name: 'Thích bài của tanvuu_fan' })` không tìm thấy). |
| (3) Root cause | Fixture của Playwright chỉ chạy khi test yêu cầu nó. AI gộp "thiết lập môi trường" (bắt buộc cho mọi test) chung với "tiện ích tuỳ chọn" (thu lỗi console), nên việc cô lập mạng phụ thuộc vào chữ ký của từng test. |
| (4) Verified manual fix | Tách fixture `isolate: [fn, { auto: true }]` chạy cho MỌI test; `consoleErrors` chỉ còn thu lỗi. Kiểm chứng: 5/5 pass; trace của test không khai báo fixture vẫn thấy request `/api/v2/posts` được fulfill bằng mock. |
| Commit fix | `5fe7977` (`git log -S "auto: true" --oneline`) |

### Entry #22 — Chỉ chặn WebSocket; Pusher tự chuyển sang HTTP (sockjs) và vẫn gọi ra Internet

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-13 |
| Exercise | 3.1 — AGENTS.md Standard & Verification CI Gates |
| Nhóm lỗi (Slide 29) | Khác — Incomplete network isolation |
| (1) Prompt issued | Như Entry #21. |
| (2) Faulty AI output | `page.routeWebSocket(/pusher\.com/, ws => ws.close())` là biện pháp duy nhất. Khi chạy, proxy vẫn ghi nhận kết nối ra `sockjs-ap1.pusher.com:443` (HTTP fallback) ngoài `ws-ap1.pusher.com`. |
| (3) Root cause | AI coi Pusher chỉ dùng WebSocket. pusher-js có chuỗi fallback (ws → xhr_streaming/xhr_polling qua sockjs), nên chặn một transport thì nó chuyển sang transport khác. Test vì thế phụ thuộc mạng thật và có thể flaky trên CI. |
| (4) Verified manual fix | Thêm `page.route(/pusher\.com/, r => r.abort())` (chặn mọi HTTP fallback) bên cạnh `routeWebSocket`. Bộ lọc lỗi console bỏ qua lỗi mạng do chính test chủ động chặn. Kiểm chứng: 5/5 pass, không còn request Pusher nào thành công. |
| Commit fix | `5fe7977` (`git log -S "route.abort()" --oneline`) |

### Entry #23 — ESLint react-hooks báo nhầm hàm `use` của Playwright fixture

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-13 |
| Exercise | 3.1 — AGENTS.md Standard & Verification CI Gates |
| Nhóm lỗi (Slide 29) | Khác — Tooling interaction |
| (1) Prompt issued | "Viết fixture Playwright theo tài liệu chính thức (`test.extend`)." |
| (2) Faulty AI output | `consoleErrors: async ({ page }, use) => { ...; await use(errors); }` → `npm run lint` lỗi `react-hooks/rules-of-hooks: React Hook "use" is called in function "consoleErrors"...`. |
| (3) Root cause | AI chép đúng ví dụ tài liệu Playwright, nhưng không xét cấu hình ESLint của project React 19, nơi `use` là tên một React Hook. Hai quy ước hợp lệ đặt cạnh nhau thì xung đột. |
| (4) Verified manual fix | Đổi tên tham số thành `provide` (tên tuỳ ý theo API Playwright). Không tắt rule ESLint. Kiểm chứng: `npm run lint` 0 lỗi. |
| Commit fix | `5fe7977` (`git log -S "await provide(" --oneline -- apps/web/e2e`) |

### Entry #24 — Bước grep chặn pattern legacy trong CI báo nhầm chuỗi mô tả

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-13 |
| Exercise | 3.1 — AGENTS.md Standard & Verification CI Gates |
| Nhóm lỗi (Slide 29) | Khác — Static analysis false positive |
| (1) Prompt issued | "Thêm step CI cấm gridfs-stream, form-data, firebase/compat, MCP v1, ReactDOM.render và URL Heroku trong source." |
| (2) Faulty AI output | Pattern có `herokuapp\.com` → khớp với chính câu mô tả `'... dead *.herokuapp.com URLs ...'` trong `packages/mcp-audit-server/src/tools/checkEnvLeaks.ts`, nên job governance sẽ đỏ trên code sạch. |
| (3) Root cause | AI cấm "từ khoá" thay vì cấm "cách dùng": tài liệu, mô tả tool và code phát hiện lỗi đều hợp lệ khi nhắc tên thứ bị cấm. Đây là lớp lỗi giống Entry #11 (scanner đọc comment). |
| (4) Verified manual fix | Chỉ bắt URL thật có scheme: `https?://[A-Za-z0-9.-]+\.herokuapp\.com`; các mục khác bắt theo cú pháp dùng (`from '...'`, `ReactDOM.render(`, `server.tool(`). Kiểm chứng: chạy trên repo → không khớp (exit 1 của grep = sạch); cài thử `fetch('https://x.herokuapp.com')`, `import FormData from 'form-data'`, `ReactDOM.render(` → bắt đủ. |
| Commit fix | `5fe7977` (`git log -S "https?://[A-Za-z0-9.-]+" --oneline`) |

### Entry #25 — `vite:command-lock` làm webServer của Playwright không khởi động khi đang mở sẵn `npm run dev`

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-13 |
| Exercise | 3.1 — AGENTS.md Standard & Verification CI Gates |
| Nhóm lỗi (Slide 29) | Khác — Environment assumption |
| (1) Prompt issued | "Cấu hình webServer cho Playwright chạy Vite ở cổng riêng 4173." |
| (2) Faulty AI output | `command: npm run dev -- --host 127.0.0.1 --port 4173 --strictPort` → trên máy dev: `Error: Found another Vite dev process for this project at http://localhost:5173/ (PID 26792). Pass --bypass-lock...`, nên `npm run test:e2e` không chạy được. |
| (3) Root cause | AI chỉ kiểm thử trong môi trường sạch (như CI), không mô phỏng tình huống phổ biến nhất của dev là đang mở sẵn dev server. Vite bản mới khoá mỗi project chỉ một dev process; AI không cập nhật hành vi này. |
| (4) Verified manual fix | Thêm `--bypass-lock` vào `webServer.command`, kèm comment: server E2E dùng cổng riêng + env giả nên chạy song song an toàn. Kiểm chứng: bật Vite ở 5173 rồi chạy `npm run test:e2e` → 5 passed. |
| Commit fix | `5fe7977` (`git log -S "--bypass-lock" --oneline`) |

### Entry #26 — CI dùng Node 22 / npm 10 trong khi lockfile sinh bằng npm 11 → `npm ci` của apps/api fail

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-13 |
| Exercise | 3.1 — AGENTS.md Standard & Verification CI Gates |
| Nhóm lỗi (Slide 29) | Khác — Environment assumption (toolchain drift CI ↔ dev) |
| (1) Prompt issued | "Viết GitHub Actions workflow chạy typecheck/lint/test cho từng package, dùng `npm ci` và cache npm." |
| (2) Faulty AI output | `env: NODE_VERSION: 22` (AI chọn "LTS phổ biến"). Run main [49068146268](https://github.com/ninitu123456/lab06/actions/runs/49068146268): job `quality (apps/api)` đỏ ở `Install dependencies` — `npm error code EUSAGE ... Missing: gcp-metadata@5.3.0 from lock file` (kèm gaxios@5.1.3, https-proxy-agent@5.0.1...), đồng thời `EBADENGINE @firebase/*: required node >=24.12.0, current v22.23.5`. 5 job còn lại xanh nên lỗi dễ bị bỏ qua. |
| (3) Root cause | AI không đối chiếu phiên bản Node/npm của máy dev (Node 24.22 / npm 11.19) — chính toolchain đã sinh `package-lock.json`. `mongodb@6.20` (dep của mongoose) khai báo `gcp-metadata ^5.2.0` là **optional peer**, trong khi `firebase-admin` đã hoist `gcp-metadata@9.3.0`; npm 11 bỏ qua optional peer lệch phiên bản, npm 10 coi đó là gói thiếu nên báo lockfile lệch. AI cũng không đọc `engines` của dependency (Firebase yêu cầu Node ≥ 24.12). |
| (4) Verified manual fix | `NODE_VERSION: 24` (npm 11) + comment giải thích trong `ci.yml`; AGENTS.md gốc cập nhật "Node ≥ 24.12 (CI dùng Node 24)". KHÔNG sinh lại lockfile bằng npm 10 (chỉ để chiều lỗi của npm cũ). Kiểm chứng: (a) tái hiện trên bản sao lockfile — `npx npm@10.9 ci --dry-run` → `EUSAGE Missing: gcp-metadata@5.3.0`; `npm ci --dry-run` (npm 11) → `added 388 packages`; (b) run PR #1 [49069689530](https://github.com/ninitu123456/lab06/actions/runs/49069689530) chạy với Node 24: `quality (apps/api)` qua `npm ci`, chỉ đỏ ở typecheck do lỗi cài sẵn; mcp-audit-server, qa-agent, e2e xanh trên Node 24; (c) cục bộ apps/api typecheck 0 lỗi, lint 0 lỗi, 16/16 test. |
| Commit fix | commit docs/ci của Exercise 3.1 (cùng commit với entry này) |

### Entry #27 — Nút Trước/Sau của story viewer dùng `disabled` làm mất focus, phím ←/→ ngừng hoạt động

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-16 |
| Exercise | Homework 1 — Media Social Platform |
| Nhóm lỗi (Slide 29) | Khác — Accessibility (WCAG 2.4.3 Focus Order) |
| (1) Prompt issued | Ngữ cảnh: task T5 trong `TASK_DECOMPOSITION.md` — "`StoriesCarousel` dùng bàn phím được, có `aria-label`". |
| (2) Faulty AI output | `<button onClick={showNext} disabled={openIndex === stories.length - 1}>` (commit `8180684`). Sang story cuối thì nút đang giữ focus bị disabled, focus rơi ra `<body>`, `onKeyDown` của dialog không nhận phím nữa. |
| (3) Root cause | AI coi `disabled` chỉ là trạng thái hiển thị, không xét việc trình duyệt bỏ focus khỏi phần tử bị disabled. axe không bắt được vì nó quét DOM tĩnh, còn lỗi chỉ xuất hiện sau một chuỗi phím. |
| (4) Verified manual fix | Dùng `aria-disabled={atStart}` / `aria-disabled={atEnd}`; `showPrevious` / `showNext` tự chặn ở hai đầu. Kiểm chứng: đổi lại thành `disabled` thì E2E "viewer opens with Enter… ←/→ navigate" fail ở bước ArrowLeft; với bản sửa thì pass. |
| Commit fix | `c3a318c` |

### Entry #28 — Đăng trùng bài và story dù đã có `clientRequestId`

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-16 |
| Exercise | Homework 1 — Media Social Platform |
| Nhóm lỗi (Slide 29) | Khác — Idempotency / race condition |
| (1) Prompt issued | Ngữ cảnh: bảng rủi ro HW1 trong `TASK_DECOMPOSITION.md` — "Bấm Đăng 2 lần / retry mạng tạo 2 bài → unique index `{ authorUid, clientRequestId }`, request lặp lại trả bài cũ". |
| (2) Faulty AI output | Server đúng nhưng client và route làm mất tác dụng: (a) `const clientRequestId = crypto.randomUUID()` chạy ở mỗi lần bấm, nên bấm lại sau lỗi mang id mới; (b) `StoryComposer` gọi `await user.getIdToken()` trước `setPhase('signing')`, nên form chưa khoá trong lúc làm mới token; (c) `await publishInserted(post)` lỗi thì trả 500 dù bài đã lưu, khiến người dùng bấm lại. |
| (3) Root cause | AI làm idempotency theo từng lớp mà không đi hết kịch bản "đã lưu nhưng client nhận lỗi". Test API gửi cùng một id hai lần nên luôn xanh, còn E2E chưa từng đăng bài. |
| (4) Verified manual fix | `nextSubmission()` giữ id khi nội dung không đổi; khoá form trước `await` đầu tiên và `if (busy) return`; `publishBestEffort()` ghi log lỗi Pusher và vẫn trả 201. Test viết trước và fail trên code cũ: 2 bài thay vì 1, 2 story thay vì 1, 500 thay vì 201. Sau khi sửa: API 34/34, web 37/37, E2E 13/13. |
| Commit fix | commit 10 của Homework 1 (cùng commit với entry này; `git log -S "nextSubmission" --oneline`) |

### Entry #29 — Form đăng bài mất focus và card tạm thiếu tương phản trong lúc upload

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-16 |
| Exercise | Homework 1 — Media Social Platform |
| Nhóm lỗi (Slide 29) | Khác — Accessibility (WCAG 2.4.3, 1.4.3) |
| (1) Prompt issued | Ngữ cảnh: task T6 và T7 trong `TASK_DECOMPOSITION.md` — `StoryComposer` và `useOptimistic` cho bài viết. |
| (2) Faulty AI output | `<button type="submit" disabled={busy}>` trong hai form: nhấn Enter để đăng thì focus mất. `.post-stream__item--pending { opacity: 0.7 }` làm mờ cả chữ, axe báo `color-contrast`. |
| (3) Root cause | Entry #27 được sửa tại một component mà không tìm cùng mẫu ở nơi khác. Các bài quét axe chỉ chạy trên trang lúc nghỉ, chưa quét lúc đang upload. |
| (4) Verified manual fix | `aria-disabled` cho nút gửi, `readOnly` cho ô chữ, chỉ làm mờ ảnh của card tạm. E2E mới kiểm tra focus và chạy axe ngay trong lúc upload: fail trên code cũ, pass sau khi sửa. |
| Commit fix | commit 10 của Homework 1 (cùng commit với entry này; `git log -S "post-stream__item--pending .post-card__media" --oneline`) |

### Entry #30 — `@axe-core/playwright` không chạy được với page tạo từ `browser.newPage()`

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-16 |
| Exercise | Homework 2 — Custom WebDev MCP Server & QA Agent |
| Nhóm lỗi (Slide 29) | Khác — API usage |
| (1) Prompt issued | Ngữ cảnh: tool `audit_wcag_route` trong `TASK_DECOMPOSITION.md`, theo code mẫu Slide 31 (`const page = await browser.newPage()`). |
| (2) Faulty AI output | `const page = await browser.newPage(); await new AxeBuilder({ page }).analyze()` → lỗi `Please use browser.newContext()`. |
| (3) Root cause | AI ghép code mẫu của slide với axe mà không biết `AxeBuilder` phải mở thêm một trang trong cùng context để gom kết quả. Context ngầm do `browser.newPage()` tạo ra không cho mở trang thứ hai. |
| (4) Verified manual fix | `const context = await browser.newContext(); const page = await context.newPage();` trong `wcagAudit.ts`. Kiểm chứng: đổi lại thành `browser.newPage()` thì 2 test của `wcagAudit.test.ts` fail với đúng thông báo trên; với bản sửa thì pass. |
| Commit fix | `9c73ded` |

### Entry #31 — `scan_env_secrets` bỏ qua hẳn file `.env`, thiếu yêu cầu "uncommitted .env configurations" của Slide 20

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-16 |
| Exercise | Homework 2 — Custom WebDev MCP Server & QA Agent |
| Nhóm lỗi (Slide 29) | Khác — Requirement drift |
| (1) Prompt issued | Ngữ cảnh: task T2 của HW2 trong `TASK_DECOMPOSITION.md` — "AST … cộng regex bắt secret dạng chuỗi". Kế hoạch do AI viết không nhắc tới file `.env`. |
| (2) Faulty AI output | `if (entry.name.startsWith('.env')) continue;` (commit `4c9d4fc`). Có file `.env` chưa được gitignore thì tool vẫn báo sạch. |
| (3) Root cause | Để tránh lộ secret, AI chọn cách bỏ qua file `.env` và coi như xong, không đối chiếu lại với Slide 20. Test được viết theo kế hoạch nên không phát hiện phần thiếu. |
| (4) Verified manual fix | `gitIgnoreStatus()` chạy `git check-ignore -q` cho từng file `.env*` (trừ `.env.example`), file chưa ignore được báo là `env-file-not-ignored` kèm tên file. Nội dung `.env` không bao giờ được mở. Kiểm chứng: 4 test trong `envFiles.test.ts` fail trên code cũ, pass sau khi sửa. |
| Commit fix | commit 10 của Homework 2 (cùng commit với entry này; `git log -S "env-file-not-ignored" --oneline`) |

### Entry #32 — Scanner báo "clean" khi chưa đọc phần lớn repo; lint đỏ mà không ai biết

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-16 |
| Exercise | Homework 2 — Custom WebDev MCP Server & QA Agent |
| Nhóm lỗi (Slide 29) | Khác — Silent failure / thiếu cổng CI |
| (1) Prompt issued | Ngữ cảnh: scaffold `packages/a11y-dev-agent` và tool quét thư mục của HW2. |
| (2) Faulty AI output | (a) `if (entry.isSymbolicLink()) continue;`: trong thư mục OneDrive scanner chỉ đọc 50 trên 155 file nhưng vẫn trả 0 phát hiện. (b) `npm run lint` có 12 lỗi `no-console` mà CI vẫn xanh. |
| (3) Root cause | (a) OneDrive đổi file đã đồng bộ thành reparse point và Node báo chúng là symlink; tool không cho thấy số file đã bỏ qua. (b) AI tạo package mới nhưng không thêm vào matrix của `ci.yml`. |
| (4) Verified manual fix | `entryKind()` so `realpath` để phân biệt symlink thật với file OneDrive; CLI dùng `print()` thay `console.log`; package được thêm vào matrix CI. Kiểm chứng: scanner đọc 159 file trên cùng repo, lint 0 lỗi, 77/77 test pass, có test giữ nguyên việc không đi theo symlink thật. |
| Commit fix | commit 10 của Homework 2 (cùng commit với entry này; `git log -S "entryKind" --oneline`) |

### Entry #33 — Dùng `sendDefaultPii` đã bị gỡ khỏi Sentry SDK v11

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-16 |
| Exercise | Homework 3 — Man Dan FC Crisis & Table Tracker |
| Nhóm lỗi (Slide 29) | Khác — Deprecated API |
| (1) Prompt issued | Ngữ cảnh: task T5 của HW3 trong `TASK_DECOMPOSITION.md` — Sentry RUM "không gửi PII". |
| (2) Faulty AI output | `Sentry.init({ sendDefaultPii: false })` → `TS2353: 'sendDefaultPii' does not exist in type 'BrowserOptions'`. |
| (3) Root cause | AI nhớ API của các bản Sentry cũ. Bản v11 thay bằng `dataCollection` và mặc định có thu thập dữ liệu người dùng, nên chỉ xoá dòng báo lỗi thì app vẫn gửi dữ liệu cá nhân. |
| (4) Verified manual fix | Khai báo `PRIVACY_DATA_COLLECTION` với `userInfo`, `cookies`, `httpHeaders`, `urlQueryParams` đều `false` và `httpBodies: []`. Kiểm chứng: thêm lại `sendDefaultPii` thì `tsc` báo đúng lỗi trên; typecheck hiện 0 lỗi. |
| Commit fix | `e48d2d9` |

### Entry #34 — Hướng dẫn chỉ đưa khối `scripts` làm `package.json` bị ghi đè

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-16 |
| Exercise | Homework 3 — Man Dan FC Crisis & Table Tracker |
| Nhóm lỗi (Slide 29) | Khác — Hướng dẫn thiếu ngữ cảnh |
| (1) Prompt issued | Ngữ cảnh: AI hướng dẫn người dùng thêm script vào `apps/mandan-tracker/package.json`. |
| (2) Faulty AI output | AI chỉ đưa đoạn `"scripts": { … }` mà không nói rõ là thay một phần. Đoạn này được dán đè lên cả file, npm báo `EJSONPARSE`. |
| (3) Root cause | AI giả định người đọc sẽ tự ghép đoạn code vào đúng chỗ. Một đoạn JSON tách riêng không phải là file JSON hợp lệ. |
| (4) Verified manual fix | Khôi phục `package.json` đầy đủ. Từ đó hướng dẫn phải đưa cả file, hoặc ghi rõ dòng cần thay. Kiểm chứng: `npm ci` và mọi script trong `package.json` chạy được. |
| Commit fix | Lỗi được sửa trước khi commit nên không có commit riêng |

### Entry #35 — Trang tràn ngang ở 360px: lần chẩn đoán đầu tiên sai

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-16 |
| Exercise | Homework 3 — Man Dan FC Crisis & Table Tracker |
| Nhóm lỗi (Slide 29) | Khác — Accessibility (WCAG 1.4.10 Reflow) |
| (1) Prompt issued | Ngữ cảnh: E2E "does not overflow horizontally on a 360px phone" fail, yêu cầu AI sửa. |
| (2) Faulty AI output | AI cho rằng flex item không co được và thêm `.site-main > * { min-width: 0 }`. Test vẫn fail. |
| (3) Root cause | AI đoán theo nguyên nhân phổ biến, không đo phần tử nào vượt ra ngoài. Thủ phạm là các `<span class="visually-hidden">` trong bảng: chúng có `position: absolute` nhưng khung cuộn không có `position`, nên định vị theo cả trang và thoát khỏi `overflow-x: auto`. |
| (4) Verified manual fix | `position: relative` cho `.table-scroll`. Dải story mới `.fan-strip` cũng có thuộc tính này. Kiểm chứng: bỏ `position: relative` khỏi hai khung đó thì trang tràn 619px và test fail dù vẫn còn `min-width: 0`; khôi phục thì pass. |
| Commit fix | `fd5998f` |

### Entry #36 — Thiếu `Sentry.reactErrorHandler` cho `createRoot` của React 19

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-16 |
| Exercise | Homework 3 — Man Dan FC Crisis & Table Tracker |
| Nhóm lỗi (Slide 29) | Deprecated React Mounting |
| (1) Prompt issued | Ngữ cảnh: task T5 của HW3 — Sentry RUM cho app React 19. |
| (2) Faulty AI output | `createRoot(container).render(…)` chỉ bọc `Sentry.ErrorBoundary`, không truyền `onUncaughtError` và `onRecoverableError`. |
| (3) Root cause | AI dùng cách tích hợp của React 18. Từ React 19, lỗi render được báo qua các callback của `createRoot`, nên lỗi nằm ngoài ErrorBoundary có thể không tới Sentry. |
| (4) Verified manual fix | `createRoot(container, { onUncaughtError: Sentry.reactErrorHandler(), onRecoverableError: Sentry.reactErrorHandler() })`. Không gắn `onCaughtError` vì ErrorBoundary đã gửi lỗi đó rồi. Kiểm chứng: typecheck đạt, E2E `?sentry-test` vẫn hiện màn hình báo lỗi. |
| Commit fix | `f4e741d` |

### Entry #37 — Trang production trắng vì cấu hình Sentry sai

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-16 |
| Exercise | Homework 3 — Man Dan FC Crisis & Table Tracker |
| Nhóm lỗi (Slide 29) | Khác — Thiếu fail-safe |
| (1) Prompt issued | Ngữ cảnh: task T8, T9 của HW3 — deploy lên Vercel qua GitHub Actions, DSN đặt trong Environment Variables của Vercel. |
| (2) Faulty AI output | `VITE_SENTRY_DSN` được lưu dạng Secret nên `vercel pull` không lấy được giá trị dùng được. `initSentry()` ném lỗi trước `createRoot`, cả trang trắng. |
| (3) Root cause | AI để `initSentry()` ném lỗi sớm theo thói quen validate env phía server. Ở trình duyệt, phần giám sát hỏng kéo theo cả app. E2E chạy với DSN rỗng nên không gặp trường hợp DSN sai. |
| (4) Verified manual fix | `initSentry()` bắt lỗi, ghi `console.error` và trả `false`, app vẫn render. Biến trên Vercel chuyển sang Type = Config vì DSN là giá trị công khai. Kiểm chứng: có regression test "never throws on a misconfigured DSN" trong `sentry.test.ts`. |
| Commit fix | `4005209` |

### Entry #38 — Hiểu sai đề HW3: làm app theo dõi chuỗi thắng thay vì khủng hoảng

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-16 |
| Exercise | Homework 3 — Man Dan FC Crisis & Table Tracker |
| Nhóm lỗi (Slide 29) | Khác — Requirement drift |
| (1) Prompt issued | Ngữ cảnh: yêu cầu AI phân rã HW3 theo Slide 21 và 32 thành `TASK_DECOMPOSITION.md`. |
| (2) Faulty AI output | Kế hoạch ghi "theo dõi chuỗi trận (chuỗi hiện tại, chuỗi thắng dài nhất, chuỗi bất bại…)". Chín commit đầu làm đúng kế hoạch này: không có chuỗi thua, bảng xếp hạng, "2nd-from-bottom delta" hay story của fan. Dữ liệu mẫu còn để đội đang thắng 4 trận. |
| (3) Root cause | Kế hoạch chỉ dẫn Slide 32 (code contract) và bỏ qua đặc tả ở Slide 21. Các test sau đó kiểm tra theo kế hoạch nên CI luôn xanh dù sai đề. |
| (4) Verified manual fix | Viết lại dữ liệu và UI theo Slide 21: `CrisisHero`, `RelegationDelta`, `StandingsTable`, `FanReactions`. Kiểm chứng: 58 test Vitest và 12 test E2E pass, gồm test chuỗi thua dừng đúng ở trận đầu tiên không thua và test khoảng cách điểm của đội áp chót. |
| Commit fix | commit 10 của Homework 3 (cùng commit với entry này; `git log -S "RelegationDelta" --oneline`) |

### Entry #39 — E2E đọc số request trước khi request kịp đi: xanh ở máy, đỏ trên CI

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-16 |
| Exercise | Bonus A1 — Optimistic UI, Idempotency & Offline Queue |
| Nhóm lỗi (Slide 29) | Khác — Flaky test / race |
| (1) Prompt issued | Ngữ cảnh: task T4 của Bonus A1, tự gửi lại khi có mạng (`038fc29`). |
| (2) Faulty AI output | Test HW1 do AI viết: `await expect(cards).toHaveCount(1); … expect(bodies).toHaveLength(2)`. CI run 49818894946 báo `Expected length: 2, Received length: 1`, cả lần chạy lại cũng đỏ. |
| (3) Root cause | Card optimistic hiện ngay khi bấm nên `toHaveCount(1)` đạt trước khi POST thứ hai rời trình duyệt. Hàng đợi mới ghi IndexedDB trước khi gửi, làm khoảng trễ này dài thêm. |
| (4) Verified manual fix | Chờ bằng `expect.poll(() => bodies.length).toBe(2)` và chờ chữ "Đang đăng…" biến mất. Trước khi sửa đã đo 30 lần: 1 lần tái hiện đúng lỗi CI và POST tới sau 10ms, không lần nào mất request. Sau khi sửa, chạy lặp 8 lần cả bộ E2E: 168/168 xanh, CI xanh. |
| Commit fix | `ab58a03` |

### Entry #40 — Bài kẹt ở `pending` khi tab khác đang giữ khoá

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-16 |
| Exercise | Bonus A1 — Optimistic UI, Idempotency & Offline Queue |
| Nhóm lỗi (Slide 29) | Khác — Race condition |
| (1) Prompt issued | Ngữ cảnh: task T4 của Bonus A1, dùng Web Locks để hai tab không gửi trùng. |
| (2) Faulty AI output | `lock(…).then((outcome) => outcome ?? 'queued')`: không lấy được khoá thì trả về 'queued' rồi thôi. |
| (3) Root cause | AI chỉ xét trường hợp tab kia gửi xong, không xét tab này biết điều đó bằng cách nào. Không có lịch kiểm tra lại nên card "Đang chờ đồng bộ" ở lại tới lần `online` hoặc tải lại trang kế tiếp. |
| (4) Verified manual fix | Không lấy được khoá thì gọi `scheduleRetry`; lần sau thấy bài đã rời store thì chỉ dọn card. Kiểm chứng: test "cleans up a post that another tab was sending" đỏ với code cũ, xanh sau khi sửa. |
| Commit fix | `ab58a03` |

### Entry #41 — Repository in-memory không giữ được ràng buộc unique khi request chạy song song

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-16 |
| Exercise | Bonus A1 — Optimistic UI, Idempotency & Offline Queue |
| Nhóm lỗi (Slide 29) | Loose API Mocking |
| (1) Prompt issued | Ngữ cảnh: task T7 của Bonus A1, test nhiều request đồng thời bằng `Promise.all`. |
| (2) Faulty AI output | Code HW1: `if (data.clientRequestId && (await this.findByClientRequestId(…))) throw …; posts.push(record)`. Test mới nhận `[201, 201]` thay vì `[200, 201]`. |
| (3) Root cause | Có `await` giữa bước kiểm tra và bước ghi nên hai request cùng thấy "chưa có". Comment ghi "giữ đúng ràng buộc unique như MongoDB" nhưng chưa test nào chạy song song thật. |
| (4) Verified manual fix | Kiểm tra và ghi trong cùng một nhịp đồng bộ, ở cả repo bài viết và story. Route không có lỗi: trên MongoDB thật, 10 request song song tạo 1 document, 7 request bị unique index chặn rồi trả lại bài cũ. |
| Commit fix | `e8ef0ad` |

### Entry #42 — Test hai tab luôn xanh vì tab thứ hai không có gì để gửi

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-16 |
| Exercise | Bonus A1 — Optimistic UI, Idempotency & Offline Queue |
| Nhóm lỗi (Slide 29) | Khác — Test không chứng minh được gì |
| (1) Prompt issued | Ngữ cảnh: task T8 của Bonus A1, E2E cho trường hợp hai tab cùng có mạng trở lại. |
| (2) Faulty AI output | Bản đầu mở tab thứ hai TRƯỚC khi đăng bài offline ở tab thứ nhất, rồi kiểm tra tổng số bài là 1. Test xanh ngay lần đầu. |
| (3) Root cause | Tab chỉ đọc IndexedDB lúc khởi động, nên tab thứ hai không biết có bài chờ. Test xanh kể cả khi không có khoá. |
| (4) Verified manual fix | Cho cả hai tab cùng mở lên khi đã có bài chờ. Kiểm chứng: 15/15 xanh khi có khoá; gỡ khoá thì 6/15 lần đỏ với `Received: 2`. |
| Commit fix | Viết lại trước khi commit; bản đúng nằm ở `7da8770` |

### Entry #43 — `migrate dev` của Prisma 7 không sinh lại client

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-16 |
| Exercise | Bonus A2 — PostgreSQL + MongoDB Polyglot Bridge |
| Nhóm lỗi (Slide 29) | Khác — Spec drift |
| (1) Prompt issued | Ngữ cảnh: task T2 của Bonus A2, tạo migration rồi chạy seed. |
| (2) Faulty AI output | Chạy `prisma migrate dev` rồi seed ngay. Seed sập: `TypeError: Cannot read properties of undefined (reading 'upsert')`. |
| (3) Root cause | AI nhớ hành vi của Prisma cũ, nơi `migrate dev` tự chạy `prisma generate`. Prisma 7 không làm vậy nữa, nên client chưa có model `Role`. |
| (4) Verified manual fix | Script `db:migrate:dev` chạy `migrate dev && prisma generate`. Kiểm chứng: dựng lại database từ đầu, seed chạy xong. |
| Commit fix | `4ff9ccf` |

### Entry #44 — Test stdio của HW2 đọc log quá sớm, CI đỏ ngẫu nhiên

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-16 |
| Exercise | Bonus A2 — PostgreSQL + MongoDB Polyglot Bridge |
| Nhóm lỗi (Slide 29) | Loose API Mocking |
| (1) Prompt issued | Ngữ cảnh: push commit 3 của Bonus A2. CI đỏ ở `packages/a11y-dev-agent`, package không bị đụng tới (run 49871261768). |
| (2) Faulty AI output | Test do AI viết ở HW2 kiểm tra stderr ngay sau khi nhận câu trả lời trên stdout: `expected '[a11y-dev-agent] stdio transport read…' to contain 'scan_env_secrets failed'`. |
| (3) Root cause | stdout và stderr là hai ống riêng, không có thứ tự chung. Trên máy CI chậm, log tới sau câu trả lời. |
| (4) Verified manual fix | Chờ log bằng `vi.waitFor`. CI của commit sau xanh. |
| Commit fix | `7b1cd4f` |

### Entry #45 — Mã lỗi trong trigger bị Prisma dịch thành "Foreign key constraint violated"

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-16 |
| Exercise | Bonus A2 — PostgreSQL + MongoDB Polyglot Bridge |
| Nhóm lỗi (Slide 29) | Khác — Error mapping |
| (1) Prompt issued | Ngữ cảnh: task T3 của Bonus A2, trigger chặn sửa và xoá audit log. |
| (2) Faulty AI output | `RAISE EXCEPTION … USING ERRCODE = 'restrict_violation'`. Lệnh bị chặn đúng, nhưng thông báo tới app là "Foreign key constraint violated". |
| (3) Root cause | `restrict_violation` là 23001, cùng nhóm 23xxx với lỗi khoá ngoại. Prisma đổi cả nhóm này thành lỗi của riêng nó và bỏ thông báo gốc. |
| (4) Verified manual fix | Bỏ `ERRCODE`, dùng mã mặc định P0001. Test kiểm tra đúng câu `is append-only` khi chạy UPDATE, DELETE, TRUNCATE. |
| Commit fix | Sửa trước khi commit; bản đúng nằm ở `7b1cd4f` |

### Entry #46 — Một dòng nhật ký hỏng chặn đối soát vĩnh viễn

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-16 |
| Exercise | Bonus A2 — PostgreSQL + MongoDB Polyglot Bridge |
| Nhóm lỗi (Slide 29) | Khác — Error handling |
| (1) Prompt issued | Ngữ cảnh: task T5 của Bonus A2, hàm `reconcile` ghi bù kết quả kiểm duyệt dở dang. |
| (2) Faulty AI output | Vòng lặp `for` không có `try/catch` cho từng dòng. Một `target_id` không phải ObjectId ném `CastError` và các dòng sau không bao giờ được xử lý. |
| (3) Root cause | AI coi lỗi là tạm thời, chạy lại sẽ qua. Nhưng bảng chỉ ghi thêm, không xoá được dòng hỏng, nên lần nào cũng dừng ở cùng một chỗ. |
| (4) Verified manual fix | Bắt lỗi theo từng dòng và kiểm tra `isValidObjectId`. Test tái hiện đỏ trước khi sửa, xanh sau khi sửa. |
| Commit fix | `df467fe` |

### Entry #47 — `ChangeStream` không bao giờ phát sự kiện `init` dù kiểu dữ liệu có khai báo

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-17 |
| Exercise | Bonus A2 — PostgreSQL + MongoDB Polyglot Bridge |
| Nhóm lỗi (Slide 29) | Khác — API bịa theo kiểu dữ liệu |
| (1) Prompt issued | Ngữ cảnh: task T6 của Bonus A2. AI đã đọc `mongodb.d.ts` 6.20 trước khi viết code, đúng quy tắc. |
| (2) Faulty AI output | `stream.on('init', () => markReady())`. Typecheck qua, nhưng `ready` không bao giờ hoàn tất: 4/4 test change stream quá hạn 5 giây. |
| (3) Root cause | `ChangeStreamEvents` khai báo `init`, nhưng `change_stream.js` chỉ chuyển tiếp `resumeTokenChanged`, `end`, `close` từ cursor bên trong. File `.d.ts` nói rộng hơn code thật. |
| (4) Verified manual fix | Dùng `resumeTokenChanged`, sự kiện được phát ngay khi MongoDB mở stream. Kiểm chứng trên MongoDB 9.0 ở máy và MongoDB 8 trong container: 4/4 xanh. |
| Commit fix | Sửa trước khi commit; bản đúng nằm ở `40822b5` |

### Entry #48 — Test để lại 5000 dòng không xoá được, làm test khác quá hạn tuỳ thứ tự chạy

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-17 |
| Exercise | Bonus A2 — PostgreSQL + MongoDB Polyglot Bridge |
| Nhóm lỗi (Slide 29) | Khác — Test isolation |
| (1) Prompt issued | Ngữ cảnh: `moderation.itest.ts` thỉnh thoảng quá hạn khi chạy cùng các file khác. |
| (2) Faulty AI output | `auditLog.itest.ts` chèn 5000 dòng `requested` để kiểm tra `EXPLAIN` và không dọn. Test `reconcile` chạy sau đó phải xử lý cả 5000 dòng. |
| (3) Root cause | Bảng chỉ ghi thêm nên không dọn được bằng DELETE, và AI không nghĩ tới việc các file dùng chung database. Vitest đổi thứ tự file theo lần chạy trước nên lỗi lúc có lúc không. |
| (4) Verified manual fix | Chèn dữ liệu mẫu trong transaction rồi rollback. Tìm ra nguyên nhân bằng cách đếm dòng còn lại trong bảng (5020 dòng `requested`). Sau khi sửa còn 20 dòng, 6 thứ tự file ngẫu nhiên đều xanh. |
| Commit fix | `40822b5` |

### Entry #49 — Mô tả cửa sổ trượt chính xác hơn thực tế

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-17 |
| Exercise | Bonus A2 — PostgreSQL + MongoDB Polyglot Bridge |
| Nhóm lỗi (Slide 29) | Khác — Tài liệu sai |
| (1) Prompt issued | Ngữ cảnh: task T7 của Bonus A2, giới hạn lượt ký upload bằng Redis. |
| (2) Faulty AI output | `.env.example` ghi "số lần … trong 60 giây bất kỳ". Log bằng chứng cho thấy dùng hết 20 lượt rồi mà `Retry-After` chỉ là 12 giây. |
| (3) Root cause | Thuật toán chỉ giữ 2 số đếm và cho lượt cũ giảm dần, nên là xấp xỉ. AI mô tả nó như bản lưu từng thời điểm. |
| (4) Verified manual fix | Giữ thuật toán (đề yêu cầu `INCR` + `EXPIRE`), sửa lại comment, `.env.example` và ghi rõ trong mục Giới hạn của tài liệu. |
| Commit fix | Commit 10 của Bonus A2 (`docs(bonus-a2): verify …`) |

### Entry #50 — Script sửa file của AI hỏng nên thay đổi không được ghi

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-16 |
| Exercise | Bonus A2 — PostgreSQL + MongoDB Polyglot Bridge |
| Nhóm lỗi (Slide 29) | Khác — Tooling |
| (1) Prompt issued | Ngữ cảnh: task T1 của Bonus A2. AI sửa nhiều file bằng một script Python rồi chạy kiểm tra ngay. |
| (2) Faulty AI output | Script có ký tự tiếng Việt trong chuỗi bytes nên dừng với `SyntaxError`. Bước kiểm tra sau đó vẫn chạy và báo lỗi typecheck, test trên code chưa sửa. |
| (3) Root cause | Python chỉ cho ký tự ASCII trong `b"…"`. Lệnh sau không phụ thuộc vào kết quả của script trước. |
| (4) Verified manual fix | Dùng chuỗi thường kèm `encoding="utf-8"` và chạy lại. Typecheck, lint, test đều xanh trước khi commit. |
| Commit fix | Sửa trước khi commit; bản đúng nằm ở `78fe695` |

### Entry #51 — `refine` của Zod vẫn chạy khi bước kiểm tra trước đã thất bại

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-17 |
| Exercise | Bonus A3 — Streamable HTTP MCP PR Reviewer |
| Nhóm lỗi (Slide 29) | Khác — API hiểu sai |
| (1) Prompt issued | Ngữ cảnh: task T1 của Bonus A3, đọc danh sách Origin từ biến môi trường. |
| (2) Faulty AI output | `z.url().refine((value) => new URL(value).origin === value)`. Giá trị `*` cho ra lỗi `Invalid URL` thay vì tên biến bị sai. |
| (3) Root cause | AI nghĩ `z.url()` thất bại thì dừng. Zod 4 vẫn chạy các `refine` phía sau để gom đủ lỗi, nên `new URL()` ném exception ra ngoài. |
| (4) Verified manual fix | Một hàm `isHttpOrigin` duy nhất, dùng `URL.canParse` trước. Test kiểm tra thông báo có tên biến cho 5 giá trị sai. |
| Commit fix | Sửa trước khi commit; bản đúng nằm ở `662c94e` |

### Entry #52 — Test gọi `tools/list` trên server chưa có tool nào

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-17 |
| Exercise | Bonus A3 — Streamable HTTP MCP PR Reviewer |
| Nhóm lỗi (Slide 29) | MCP Spec Drift |
| (1) Prompt issued | Ngữ cảnh: task T2 của Bonus A3, test endpoint `POST /mcp`. |
| (2) Faulty AI output | Test mong đợi HTTP 200 cho `tools/list`, nhận 404. |
| (3) Root cause | Server chỉ khai báo năng lực `tools` khi đã đăng ký ít nhất một tool. Giao thức 2026-07-28 trả "không có method này" bằng HTTP 404, không phải 200 kèm lỗi như bản cũ. |
| (4) Verified manual fix | Test dùng `server/discover`, method mà server nào cũng có. |
| Commit fix | Sửa trước khi commit; bản đúng nằm ở `878214c` |

### Entry #53 — Bấm nút chuyển trang làm mất toàn bộ số đo

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-17 |
| Exercise | Bonus A3 — Streamable HTTP MCP PR Reviewer |
| Nhóm lỗi (Slide 29) | Khác — Browser automation |
| (1) Prompt issued | Ngữ cảnh: task T5 của Bonus A3, đo INP bằng cách bấm các nút trên trang. |
| (2) Faulty AI output | `if (page.url() !== startUrl) break;` rồi đọc số đo. Test trang có nút chuyển hướng báo `Execution context was destroyed`. |
| (3) Root cause | Kiểm tra URL không kịp: lệnh đọc số đo chạy đúng lúc trang đang được thay. Kể cả kịp thì số đo của trang cũ cũng đã mất. |
| (4) Verified manual fix | Chặn điều hướng của trang chính trong lúc bấm. Trang đứng yên, cú bấm vẫn được tính. Sau đó thêm phím Esc để đóng hộp thoại che các nút còn lại. |
| Commit fix | `1fa2026`, `02d49ec` |

### Entry #54 — Lặp lại lỗi `vite:command-lock` đã ghi ở Entry #25

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-17 |
| Exercise | Bonus A3 — Streamable HTTP MCP PR Reviewer |
| Nhóm lỗi (Slide 29) | Khác — Tooling / lặp lại lỗi cũ |
| (1) Prompt issued | Ngữ cảnh: task T8 của Bonus A3, chạy hai bản preview cùng lúc để so trước và sau. |
| (2) Faulty AI output | Hai lệnh `vite preview` không có `--bypass-lock`. Bản thứ hai không khởi động: `Found another Vite preview process for this project`. |
| (3) Root cause | Lỗi này đã nằm trong nhật ký nhưng AI không tra lại trước khi viết lệnh mới. |
| (4) Verified manual fix | Thêm `--bypass-lock` và ghi lý do ngay trong workflow. Phát hiện nhờ chạy thử cả luồng ở máy trước khi push. |
| Commit fix | Sửa trước khi commit; bản đúng nằm ở `02d49ec` |

### Entry #55 — Báo "không thấy regression" khi chưa hề so sánh

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-17 |
| Exercise | Bonus A3 — Streamable HTTP MCP PR Reviewer |
| Nhóm lỗi (Slide 29) | Khác — Kết luận sai |
| (1) Prompt issued | Ngữ cảnh: task T7 của Bonus A3, tiêu đề của comment review. |
| (2) Faulty AI output | Không đo được bản gốc thì số regression là 0, và tiêu đề ghi "không thấy regression". |
| (3) Root cause | AI coi "không tìm thấy" và "chưa kiểm tra" là một. Người đọc lướt tiêu đề sẽ tin là PR an toàn. |
| (4) Verified manual fix | Tiêu đề thành "chưa so sánh được với bản gốc". Test `does not call anything a regression when the base preview is broken` kiểm tra cả hai chiều. |
| Commit fix | Sửa trước khi commit; bản đúng nằm ở `d0036dc` |

### Entry #56 — Các lỗi nhỏ bị typecheck và ESLint chặn

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-17 |
| Exercise | Bonus A3 — Streamable HTTP MCP PR Reviewer |
| Nhóm lỗi (Slide 29) | Khác — Static checks |
| (1) Prompt issued | Ngữ cảnh: task T6, T7 của Bonus A3. |
| (2) Faulty AI output | Biến `_omitted` không dùng khi bỏ khoá `$schema` (ESLint). Đọc object bằng khoá `string` trong `run.test.ts` (TS7053). `toMatchObject({ GITHUB_TOKEN: undefined })` đòi khoá phải tồn tại. |
| (3) Root cause | Thói quen từ dự án có cấu hình lỏng hơn: quy tắc ở đây chỉ bỏ qua tham số, không bỏ qua biến bắt đầu bằng `_`. |
| (4) Verified manual fix | Hàm `toParameters` lọc khoá, kiểu `Record<string, Snapshot>`, và `toBeUndefined()`. Không tắt quy tắc nào. |
| Commit fix | Sửa trước khi commit |

### Entry #57 — Đoán sai hình dạng lỗi và tuỳ chọn `timeout` của Cloudinary SDK

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-17 |
| Exercise | Bonus A4 — Security, Magic-Byte Sniffing & INP Hardening |
| Nhóm lỗi (Slide 29) | Khác — API hiểu sai |
| (1) Prompt issued | Ngữ cảnh: task T3 của Bonus A4, API hỏi Cloudinary định dạng thật của ảnh. |
| (2) Faulty AI output | `z.object({ http_code: z.number() })` cho lỗi, và `cloudinary.api.resource(id, { timeout: 5000 })`. Ảnh không tồn tại trả 503 thay vì 400. |
| (3) Root cause | SDK bọc lỗi HTTP trong `{ error: { http_code } }`, trong khi lỗi mạng thì không bọc. Tuỳ chọn `timeout` chỉ gọi `request.setTimeout` mà không ai nghe sự kiện, nên request không bao giờ bị huỷ. Object lỗi còn chứa `request_options.auth` là `<key>:<secret>`: in nguyên object ra log là lộ secret. |
| (4) Verified manual fix | Đọc `{ error }`, tự giới hạn thời gian bằng `Promise.race`, chỉ giữ lại câu mô tả lỗi. Test dùng SDK thật gọi tới server giả, kiểm tra cả việc secret không có trong lỗi. |
| Commit fix | Sửa trước khi commit; bản đúng nằm ở `247b812` |

### Entry #58 — Test "giả" lại gọi ra Cloudinary thật

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-17 |
| Exercise | Bonus A4 — Security, Magic-Byte Sniffing & INP Hardening |
| Nhóm lỗi (Slide 29) | Loose API Mocking |
| (1) Prompt issued | Ngữ cảnh: task T3 của Bonus A4, viết test cho lỗi ở trên. |
| (2) Faulty AI output | `vi.stubEnv("CLOUDINARY_URL", ...)` trong `beforeAll`, nhưng đầu file đã `import { createApp }`. Test fail với câu `disabled api_key`, là câu trả lời của máy chủ Cloudinary thật. |
| (3) Root cause | SDK đọc cấu hình ngay lúc được nạp. Import ở đầu file nạp SDK trước khi test kịp đổi địa chỉ. Chỉ có key giả `1111…` bị gửi đi. |
| (4) Verified manual fix | Tách thành `cloudinaryLookup.test.ts`, chỉ nạp SDK bằng `import()` sau khi server giả đã chạy; ghi lý do ở đầu file. |
| Commit fix | Sửa trước khi commit; bản đúng nằm ở `247b812` |

### Entry #59 — Lỗi của code cũ mà bộ test cũ không thấy

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-17 |
| Exercise | Bonus A4 — Security, Magic-Byte Sniffing & INP Hardening |
| Nhóm lỗi (Slide 29) | Accessibility / Khác — Error mapping |
| (1) Prompt issued | Ngữ cảnh: task T1, T4, T5 của Bonus A4, viết test trước khi sửa. |
| (2) Faulty AI output | Code sinh ở các bài trước: vòng focus `#f59e0b` trên nền trắng; nút submit `disabled` khi đang đăng nhập; `aria-label="Bỏ thích bài của …"` trên nút ghi "♥ Đã thích"; JSON hỏng trả HTTP 500. |
| (3) Root cause | axe không đo tương phản của vòng focus và không theo dõi focus. Test cũ chỉ quét trang lúc mới mở, chưa bấm nút nào nên nhãn sai chưa xuất hiện. Không có test nào gửi body hỏng. |
| (4) Verified manual fix | Vòng focus `light-dark(#b45309, #fbbf24)`, `aria-disabled`, nhãn cố định kèm `aria-pressed`, map lỗi của `express.json()` sang 400 và 413. Mỗi lỗi có một test fail trước khi sửa. |
| Commit fix | `eb30977`, `03acf4b`, `7e85a06` |

### Entry #60 — Trả focus về đầu trang nhưng focus vẫn mất

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-17 |
| Exercise | Bonus A4 — Security, Magic-Byte Sniffing & INP Hardening |
| Nhóm lỗi (Slide 29) | Accessibility |
| (1) Prompt issued | Ngữ cảnh: task T5 của Bonus A4, đăng nhập xong thì nút vừa bấm biến mất. |
| (2) Faulty AI output | `await action(); restoreFocus.current = true;` và điều kiện `document.activeElement !== document.body`. E2E báo tiêu đề trang không có focus. |
| (3) Root cause | Hai giả định sai về thứ tự: giao diện có thể đổi trước khi promise xong; và khi hộp thoại vừa đóng, trình duyệt còn giữ focus ở nút đã ẩn cho tới lần vẽ sau, nên `activeElement` chưa phải `<body>`. |
| (4) Verified manual fix | Đánh dấu trước khi gọi, và coi phần tử không còn hiện (`checkVisibility()`) là mất focus. Thêm `key` cho nút Đăng xuất để React không tái sử dụng nút Đăng ký. |
| Commit fix | Sửa trước khi commit; bản đúng nằm ở `7e85a06` |

### Entry #61 — Lỗi của model AI bị nuốt, không có dòng log nào

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-17 |
| Exercise | Bonus A4 — Security, Magic-Byte Sniffing & INP Hardening |
| Nhóm lỗi (Slide 29) | Khác — Error handling |
| (1) Prompt issued | Ngữ cảnh: task T6 của Bonus A4, stream gợi ý mô tả. |
| (2) Faulty AI output | `catch (error) { if (!abort.signal.aborted) console.error(...) }` để bỏ qua trường hợp người dùng bấm Dừng. |
| (3) Root cause | Model lỗi giữa chừng thì `pipeline` đóng kết nối, kết nối đóng thì `abort()` chạy. Tới lúc vào `catch`, signal luôn đã huỷ, nên mọi lỗi đều bị coi là người dùng bấm Dừng. |
| (4) Verified manual fix | Phân biệt bằng mã `ERR_STREAM_PREMATURE_CLOSE`. Một test cho mỗi phía: model lỗi phải có log, người dùng dừng thì không. |
| Commit fix | Sửa trước khi commit; bản đúng nằm ở `dd4662f` |

### Entry #62 — Tin rằng gom token luôn làm INP giảm, và đo INP khi máy đang bận

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-17 |
| Exercise | Bonus A4 — Security, Magic-Byte Sniffing & INP Hardening |
| Nhóm lỗi (Slide 29) | Khác — Kết luận sai |
| (1) Prompt issued | Ngữ cảnh: task T8 của Bonus A4, đo INP có và không gom. |
| (2) Faulty AI output | Bản nháp đầu chỉ đo component của app và chờ INP giảm: hai cách cho số như nhau. Bản sau chạy song song với các test khác: 2 test lúc đậu lúc rớt. |
| (3) Root cause | Mỗi lần cập nhật chỉ vẽ một đoạn chữ nên vốn đã nhanh. Số đo thời gian thật lấy lúc nhiều trình duyệt cùng chạy là số của máy, không phải của trang. |
| (4) Verified manual fix | Thêm kịch bản state đặt ở component cha (80 → 24 ms) và ghi thẳng rằng app này không giảm INP, chỉ giảm số lần cập nhật. Test INP thành project riêng, chạy sau cùng, lần lượt. |
| Commit fix | Sửa trước khi commit; bản đúng nằm ở `75fd8aa` |

### Entry #63 — CI đỏ vì Docker Hub giới hạn lượt tải

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-17 |
| Exercise | Bonus A4 — Security, Magic-Byte Sniffing & INP Hardening |
| Nhóm lỗi (Slide 29) | Khác — CI |
| (1) Prompt issued | Ngữ cảnh: job `integration` của commit 6 và 7 trong Bonus A4. Run 49895350640, 49895805406. |
| (2) Faulty AI output | Workflow sinh ở Bonus A2 dùng `image: postgres:17-alpine`. Lỗi: `failed to fetch oauth token … 429 Too Many Requests`. Bản sửa đầu tiên chuyển sang `public.ecr.aws` cũng bị `toomanyrequests` khi thử ở máy. |
| (3) Root cause | Docker Hub giới hạn theo IP, máy CI dùng chung IP với nhiều dự án khác. Code không sai, 9 job còn lại đều xanh. |
| (4) Verified manual fix | Dùng `mirror.gcr.io/library/…`, đã so digest của cả ba image với Docker Hub. CI xanh lại ở commit kế tiếp. |
| Commit fix | `b7fb60c` |

### Entry #64 — Các lỗi nhỏ bị typecheck, ESLint và test chặn

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-17 |
| Exercise | Bonus A4 — Security, Magic-Byte Sniffing & INP Hardening |
| Nhóm lỗi (Slide 29) | Khác — Static checks |
| (1) Prompt issued | Ngữ cảnh: task T2, T4, T6, T8, T9 của Bonus A4. |
| (2) Faulty AI output | `res.vary([...])` (TS2345), `Array.fromAsync` (TS2550), `import "node:fs"` trong `src/` của web (TS2591), khai báo component trong file có `createRoot` (`react-refresh`), tên test có `Math.random()` (`Test not found in the worker process`), axe với `browser.newPage()` (`Please use browser.newContext()`). |
| (3) Root cause | Viết theo trí nhớ về API rộng hơn kiểu thật của thư viện, hoặc quên rằng Playwright nạp file test hai lần. |
| (4) Verified manual fix | Sửa theo đúng kiểu của thư viện, không tắt quy tắc nào. |
| Commit fix | Sửa trước khi commit |



### Entry #65 — Parameter property bị `erasableSyntaxOnly` chặn

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-20 |
| Exercise | Mini project S3T Pulse — commit 4 (P3) |
| Nhóm lỗi (Slide 29) | Khác — TypeScript config drift |
| (1) Prompt issued | "Viết `ApiError` cho `apiClient.ts` của capstone web, TS strict." |
| (2) Faulty AI output | `constructor(message: string, readonly status: number)` → `TS1294: This syntax is not allowed when 'erasableSyntaxOnly' is enabled`. |
| (3) Root cause | AI viết theo thói quen TS cũ; tsconfig của Vite 8 bật `erasableSyntaxOnly` (chỉ cho cú pháp xoá được khi bỏ kiểu), parameter property sinh code JS nên bị cấm. |
| (4) Verified manual fix | Khai báo `readonly status: number;` thành field và gán trong constructor; `npm run build` qua. |
| Commit fix | Sửa trước khi commit; bản đúng nằm ở `0b35495` |

### Entry #66 — `vi.fn()` làm mất chữ ký generic của `requestUserInteraction`

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-20 |
| Exercise | Mini project S3T Pulse — commit 11 (P10, WebMCP) |
| Nhóm lỗi (Slide 29) | Loose API Mocking |
| (1) Prompt issued | "Test `requestConsent` bọc dialog trong `client.requestUserInteraction` khi agent cung cấp." |
| (2) Faulty AI output | `const requestUserInteraction = vi.fn(<T,>(cb: () => Promise<T>) => cb());` → `TS2322: Mock<...> is not assignable ... 'unknown' is not assignable to type 'T'`. |
| (3) Root cause | Kiểu `Mock` của Vitest không giữ được hàm generic; kiểu trả về bị suy thành `Promise<unknown>`. |
| (4) Verified manual fix | Dùng hàm generic thật + biến đếm số lần gọi; `npm run build` và `npm test` qua. |
| Commit fix | Sửa trước khi commit; bản đúng nằm ở `b5c4bd5` |

### Entry #67 — Form hồ sơ tràn ngang 24px ở 320px

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-20 |
| Exercise | Mini project S3T Pulse — commit 7 (CSS), phát hiện ở commit 13 |
| Nhóm lỗi (Slide 29) | Khác — WCAG 1.4.10 Reflow |
| (1) Prompt issued | "Viết CSS cho form hồ sơ có ô upload ảnh bằng chứng." |
| (2) Faulty AI output | `<fieldset class="uploader">` + `input[type=file]` không giới hạn bề rộng. Playwright: `scrollWidth - innerWidth = 24` ở `/dossier/:id` (chỉ trang của tác giả). |
| (3) Root cause | `<fieldset>` mặc định `min-inline-size: min-content`; ô chọn file có bề rộng nội tại ~250px; cộng padding vượt 320px. Test thủ công trên desktop không thấy. |
| (4) Verified manual fix | `.uploader { min-inline-size: 0 }`, `input[type=file] { width: 100%; min-width: 0; max-width: 100% }`; E2E 31/31. |
| Commit fix | `17d6eaf` |

### Entry #68 — API chỉ chạy `npm test`, lỗi typecheck/lint tồn tại từ commit 6–9

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-20 |
| Exercise | Mini project S3T Pulse — commit 6–9, phát hiện ở commit 14 |
| Nhóm lỗi (Slide 29) | Khác — Static checks |
| (1) Prompt issued | Hướng dẫn từng commit của API chỉ yêu cầu chạy `npm install` + `npm test`. |
| (2) Faulty AI output | `req.params.id` sau `authGuard` có kiểu `string \| string[] \| undefined` (TS2345 × 7); `supertest.send(body: unknown)` (TS2345); destructure `_secret`, `_key` không dùng (`no-unused-vars`). |
| (3) Root cause | Vitest không kiểm tra kiểu. Khi có middleware đứng trước handler, type Express 5 không suy ra params từ chuỗi route; ESLint của API không bỏ qua biến có tiền tố `_`. |
| (4) Verified manual fix | Helper `idParam(req)` (chỉ nhận chuỗi, còn lại → 404), `body: object`, hàm `without()` cho test env; thêm job `quality` chạy typecheck + lint cho cả 3 package. |
| Commit fix | `65b9dbb` |

### Entry #69 — Đọc ref trong lúc render (`react-hooks/refs`) làm job web đỏ

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-20 |
| Exercise | Mini project S3T Pulse — commit 11, phát hiện ở CI commit 14 |
| Nhóm lỗi (Slide 29) | Deprecated React patterns |
| (1) Prompt issued | "Đăng ký tool WebMCP 1 lần, đọc trạng thái đăng nhập lúc tool chạy." |
| (2) Faulty AI output | `useMemo(() => createPulseTools({ isSignedIn: () => authRef.current.status === 'signedIn', ... }))` → `Cannot access refs during render` (eslint-plugin-react-hooks v7, React Compiler rules). |
| (3) Root cause | Mẫu "latest ref" cũ; rule mới cấm truyền closure đọc ref vào hàm gọi trong lúc render. Ở máy chỉ chạy `test`/`build`, chưa chạy `lint` cho web. |
| (4) Verified manual fix | Bỏ ref, đưa `auth` vào deps của `useMemo`; tool được tạo lại và đăng ký lại (bản cũ gỡ qua `AbortSignal`). Lint 0 lỗi, E2E WebMCP 4/4. |
| Commit fix | `d4f77c1` |

### Entry #70 — Test skip link bấm Tab khi route lazy chưa tải xong

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-20 |
| Exercise | Mini project S3T Pulse — commit 14 (code splitting) |
| Nhóm lỗi (Slide 29) | Khác — Flaky test |
| (1) Prompt issued | "Tách code theo route bằng `lazy` để giảm bundle." |
| (2) Faulty AI output | Test cũ `goto('/')` rồi bấm `Tab` ngay → skip link `inactive` (5s timeout). |
| (3) Root cause | Với route lazy, trang hiện `hydrateFallbackElement` trong lúc tải chunk; layout (có skip link) chưa có trong DOM khi phím Tab được gửi. |
| (4) Verified manual fix | Chờ `<h1>` hiển thị trước khi bấm Tab (giống các test khác); 31/31. |
| Commit fix | `65b9dbb` |

### Entry #71 — Firebase Admin `applicationDefault()` làm API chết trên Railway

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-20 |
| Exercise | Mini project S3T Pulse — commit 5, phát hiện khi deploy |
| Nhóm lỗi (Slide 29) | Storage / secret handling |
| (1) Prompt issued | "Firebase Admin v10+ Bearer guard cho Express." |
| (2) Faulty AI output | `initializeApp({ credential: applicationDefault(), projectId })` + env bắt buộc `GOOGLE_APPLICATION_CREDENTIALS` (file service account). Railway log: `Missing/invalid env vars ... GOOGLE_APPLICATION_CREDENTIALS`, deploy CRASHED. |
| (3) Root cause | `verifyIdToken` chỉ cần `projectId` để tải public key của Google; service account là thừa và buộc phải đưa một file bí mật lên server. |
| (4) Verified manual fix | `initializeApp({ projectId })`, biến credentials thành tuỳ chọn; production: `/api/health` 200, đăng nhập và ký petition chạy. |
| Commit fix | `65b9dbb` |

### Entry #72 — WebMCP: API trong ghi nhớ của AI đã lỗi thời

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-20 |
| Exercise | Mini project S3T Pulse — commit 11 (P10) |
| Nhóm lỗi (Slide 29) | MCP Spec Drift |
| (1) Prompt issued | "WebMCP tools có `requestUserInteraction` cho thao tác ghi." |
| (2) Faulty AI output | Bản nháp dùng `navigator.modelContext.provideContext(...)` và giả định `agent.requestUserInteraction` luôn có. |
| (3) Root cause | Spec còn thay đổi: tài liệu Chrome hiện dùng `document.modelContext.registerTool(tool, { signal })`, có `consequentialHint`, không còn nhắc `requestUserInteraction`. |
| (4) Verified manual fix | Đọc tài liệu Chrome trước khi viết; dò cả `document`/`navigator`; tool ghi gắn `consequentialHint` **và** luôn hiện dialog của trang (bọc trong `requestUserInteraction` nếu agent có); nút đồng ý chỉ nhận `isTrusted`. E2E stub `document.modelContext`: 5 tool đăng ký, đường agent vẫn cần đồng ý. |
| Commit fix | Sửa trước khi commit; bản đúng nằm ở `b5c4bd5` |

### Entry #73 — Deploy: token Vercel cũ và Railway bỏ qua commit sau khi Re-run

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-20 |
| Exercise | Mini project S3T Pulse — commit 14 (P13) |
| Nhóm lỗi (Slide 29) | Khác — Deploy config |
| (1) Prompt issued | "Workflow deploy web lên Vercel, API lên Railway có Wait for CI." |
| (2) Faulty AI output | (a) Dùng lại `VERCEL_TOKEN` của HW3 → `Project not found` dù Project ID và Team ID đúng (đã đối chiếu qua Vercel API). (b) Nói "CI xanh thì Railway tự deploy" → 2 deploy của commit 14 bị SKIPPED vì lần push đầu CI đỏ; *Re-run* trên GitHub không kích hoạt lại Railway, smoke `/api/health` 404 (`Application not found`). |
| (3) Root cause | (a) Token cũ không có quyền với project mới tạo. (b) Railway quyết định deploy/skip tại thời điểm push, không theo dõi lần chạy lại. |
| (4) Verified manual fix | Tạo token mới phạm vi team; chạy *Deploy Latest Commit* cho `pulse-api` → SUCCESS, `/api/health` 200 qua Vercel. Ghi giới hạn này vào `capstone/README.md` và `capstone/AGENTS.md`. |
| Commit fix | Cấu hình ngoài repo; tài liệu ở commit docs(pulse) |

### Entry #74 — Evidence S3T Pulse: Vite 8 chặn preview thứ hai dù khác cổng

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-20 |
| Exercise | Mini project S3T Pulse — ảnh bằng chứng (`npm run evidence`) |
| Nhóm lỗi (Slide 29) | Khác — Tool version drift |
| (1) Prompt issued | "Tạo ảnh PNG bằng chứng cho S3T Pulse: chạy lệnh thật (gồm `npm test` của e2e, `npx lhci autorun`) rồi chụp UI trên bản preview local." |
| (2) Faulty AI output | `playwright.evidence.config.ts` bật preview evidence ở cổng 4176 và cho rằng khác cổng là đủ để chạy song song với preview 4175 của `npm test` và lhci. Lần chạy đầu: test 04 đỏ, `Error: Found another Vite preview process for this project at http://127.0.0.1:4176/ ... Pass --bypass-lock`, 16 test còn lại không chạy. |
| (3) Root cause | Vite 8 ghi "command lock" trong `node_modules/.vite/lock` và từ chối tiến trình `preview` thứ hai của cùng project, bất kể cổng. AI dựa vào hành vi của Vite cũ, không đọc lại CLI của bản đang cài (8.4.4). |
| (4) Verified manual fix | Đọc `scanCommandLocks` trong `vite/dist/node/cli.js`; thêm `--bypass-lock` chỉ cho preview của evidence (không ghi lock), không đụng lệnh của `npm test` và lhci. Chạy lại `npm run evidence`: `npm test` lồng bên trong 31/31 pass, lhci 3 URL × 3 lần chạy xong, 19 ảnh được tạo (ảnh 18 bỏ vì máy không có ffmpeg). |
| Commit fix | Sửa trước khi commit; bản đúng nằm ở commit `docs(pulse): add screenshot evidence for S3T Pulse` |

### Entry #75 — Evidence S3T Pulse: đoán sai nội dung trang GitHub Actions

| Trường | Nội dung |
|---|---|
| Ngày | 2026-12-20 |
| Exercise | Mini project S3T Pulse — ảnh bằng chứng (`npm run evidence`) |
| Nhóm lỗi (Slide 29) | Hallucination — giả định giao diện bên ngoài |
| (1) Prompt issued | "Chụp trang workflow s3t-pulse.yml, lần chạy mới nhất xanh (repo public, không đăng nhập)." |
| (2) Faulty AI output | Ảnh 20 assert rằng trang hiện SHA 7 ký tự của run mới nhất (`getByText('53c6da6')`). Test đỏ: `element(s) not found`. |
| (3) Root cause | Run mới nhất (#3) chạy thủ công, GitHub hiển thị `#3: by <user>` thay vì `Commit <sha>`. AI giả định mọi dòng đều có SHA mà không xem cây accessibility của trang. |
| (4) Verified manual fix | Đọc `error-context.md` (snapshot ARIA); so dòng đầu danh sách theo tên truy cập `completed successfully: Run <run_number> of S3T Pulse CI/CD`, lấy `run_number`, `status`, `conclusion` từ GitHub REST API công khai. Chạy lại test 20: pass, ảnh khớp run #3 xanh. |
| Commit fix | Sửa trước khi commit; bản đúng nằm ở commit `docs(pulse): add screenshot evidence for S3T Pulse` |
