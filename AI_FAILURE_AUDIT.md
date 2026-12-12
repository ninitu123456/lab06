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
| Commit fix | `HASH_BUOC_2` |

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
| (2) Faulty AI output | Reset state bằng một effect riêng (xem diff bên dưới). Linter báo: `react(set-state-in-effect): Calling setState synchronously within an effect can trigger cascading renders`. |
| (3) Root cause | LLM học theo pattern cũ "đồng bộ state theo prop bằng useEffect". Thực tế effect chỉ dùng để đồng bộ với hệ thống **bên ngoài** React; reset state do một **sự kiện** (đóng dialog) gây ra thì phải làm ngay trong event handler. Gọi setState trong effect khiến component render 2 lần cho mỗi thay đổi, cùng nhóm lỗi với "keystroke auth storm" ở legacy p.5. |
| (4) Verified manual fix | Xoá effect, gom việc reset lỗi vào `handleClose()` và gọi nó ở nút Huỷ, sự kiện `onClose` của `<dialog>` (Esc) và sau khi submit thành công. Kiểm chứng: `npm run lint` → 0 warning; mở/đóng dialog bằng Huỷ, Esc và submit đều không còn lỗi cũ. |
| Commit fix | `HASH_BUOC_4` |

```diff
- // Reset lỗi mỗi lần đổi chế độ / mở lại.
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