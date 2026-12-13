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
| Commit fix | `HASH_01_B2` |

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
| Commit fix | `HASH_01_B4` |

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
| Commit fix | `HASH_02_B4` |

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
| Commit fix | `HASH_02_B2` |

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
| Commit fix | `HASH_11_B2` |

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
| Commit fix | `HASH_11_B2` |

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
| Commit fix | `HASH_12_B2` |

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
| Commit fix | `HASH_12_B2` |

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
| Commit fix | `HASH_12_B2` |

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
| Commit fix | `HASH_21_B2` |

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
| Commit fix | `HASH_21_B2` |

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
| Commit fix | `HASH_21_B2` |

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
| Commit fix | Commit `fix(mcp): verify Exercise 2.1 ...` (cùng commit với entry này) |