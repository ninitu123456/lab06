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