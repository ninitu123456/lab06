# AGENTS.md — apps/web (ưu tiên hơn AGENTS.md gốc trong thư mục này)

## Commands
- `npm run dev` (http://localhost:5173, proxy `/api` → `http://127.0.0.1:5000`)
- `npm run typecheck` · `npm run lint` · `npm test` · `npm run build`
- `npm run test:e2e` — Playwright + axe (lần đầu: `npx playwright install chromium`)

## Local rules
- Mount bằng `createRoot` (đã có guard `#root`); không thêm `ReactDOM.render`.
- Mọi biến môi trường đọc qua `src/lib/env.ts` (Zod). Chỉ biến `VITE_*` public; KHÔNG thêm secret.
- Upload ảnh đi theo `src/lib/mediaUpload.ts` (xin chữ ký → Cloudinary → JSON). Không gửi file tới `/api`.
- Feed real-time: merge qua `mergePost` (dedupe `_id`), teardown Pusher đủ `unbind_all` / `unsubscribe` / `disconnect`.
- Component tương tác: `<button type="button">` + `aria-pressed` / `aria-label`; form dùng `onSubmit` + Zod.
- Unit test: `src/**/*.test.ts` (Vitest). E2E: `e2e/*.e2e.ts` (Playwright) — KHÔNG đặt tên `*.spec.ts`.
- E2E không được gọi mạng thật: dùng fixture `test` từ `e2e/fixtures.ts`.
- Đăng bài luôn đi qua hàng đợi `src/lib/outboxEngine.ts` (Bonus A1), không gọi thẳng `sendPost` từ component. Gửi lại phải giữ nguyên `clientRequestId`.
- Đổi cấu trúc IndexedDB: tăng `OUTBOX_DB_VERSION` và thêm một bước mới trong `upgrade()`; không sửa bước cũ, vì máy người dùng có thể còn bài đang chờ.
- Chọn ảnh luôn dùng `ImageField`; nhận dạng ảnh bằng `readImageType` (`src/lib/imageFile.ts`), không dùng `file.type`. Bước này chỉ báo lỗi sớm, bước quyết định nằm ở API.
- Màu chỉ lấy từ token trong `src/index.css` (`light-dark()`), không viết mã màu trong component hay `App.css`. Thêm màn hình mới thì thêm vào `e2e/screens.ts` để axe kiểm tra tương phản ở cả hai theme.
- Mọi phần tử bấm được tối thiểu 44x44 px, không gỡ `outline`. Nút đang chạy dùng `aria-disabled`, không dùng `disabled` (mất focus). Hộp thoại mới phải có trong `e2e/keyboard.e2e.ts`.
- Chữ do AI stream về luôn đi qua `createFrameBatcher`, không `setState` mỗi token. State của phần stream nằm trong component nhỏ nhất (`CaptionSuggestion`) để bảng tin không render theo.
- Nội dung AI viết chỉ thay chữ của người dùng sau khi họ bấm đồng ý. Kết nối đứt giữa chừng thì bỏ phần dở.
- `npm run lighthouse`: build rồi chấm ở cả hai theme bằng dữ liệu mẫu. Trang đo INP nằm ở `e2e/inp/`, không được import vào `src/`.
