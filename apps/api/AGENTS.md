# AGENTS.md — apps/api (ưu tiên hơn AGENTS.md gốc trong thư mục này)

## Commands
- `npm run dev` (cần MongoDB local `127.0.0.1:27017` và `.env` đã điền)
- `npm run typecheck` · `npm run lint` · `npm test` (Vitest + Supertest, không cần Mongo/Firebase thật)

## Local rules
- Express 5: handler `async`, ném lỗi (`HttpError`, `ZodError`) — `errorHandler` map 400/401/500. Không try/catch thủ công.
- Mọi route ghi dữ liệu đi qua `authGuard` (Firebase Bearer → 401).
- Validate body bằng Zod (`src/lib/schemas.ts`) — phải khớp hợp đồng `apps/web/src/types/media.ts`.
- Media: chỉ KÝ upload (`signDirectUpload`); route `/avatar` là ngoại lệ duy nhất nhận file (Multer memory ≤ 5MB + magic bytes).
- Mongoose 8: `mongoose.connect(uri, { serverSelectionTimeoutMS })`, không flag cũ, không callback. Giữ Mongoose 8 (xem TASK_DECOMPOSITION 1.2).
- `app.listen(PORT, '127.0.0.1')` — không bind `0.0.0.0`.
- Test tạo app qua `createApp(deps)` để inject auth giả; không import `src/server.ts` trong test.
- Request lặp cùng `clientRequestId`: trả document cũ qua `sendReplay` (200 + `Idempotent-Replayed: true`), không ghi DB, không phát Pusher.
