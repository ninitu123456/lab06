# AGENTS.md — apps/api (ưu tiên hơn AGENTS.md gốc trong thư mục này)

## Commands
- `npm run dev` (cần MongoDB local `127.0.0.1:27017` và `.env` đã điền)
- `npm run typecheck` · `npm run lint` · `npm test` (Vitest + Supertest, không cần Mongo/Firebase thật)
- `npm run db:up` · `npm run db:migrate` · `npm run db:seed` · `npm run db:studio` · `npm run db:down` (PostgreSQL + Redis bằng Docker)
- `npm run db:migrate:dev` sau khi sửa `prisma/schema.prisma` (tạo migration VÀ sinh lại client)
- `npm run test:integration` (cần `db:up` và MongoDB replica set) · `npm run role:grant -- <email|uid> moderator` · `npm run evidence`

## Local rules
- Express 5: handler `async`, ném lỗi (`HttpError`, `ZodError`) — `errorHandler` map 400/401/500. Không try/catch thủ công.
- Mọi route ghi dữ liệu đi qua `authGuard` (Firebase Bearer → 401).
- Validate body bằng Zod (`src/lib/schemas.ts`) — phải khớp hợp đồng `apps/web/src/types/media.ts`.
- Media: chỉ KÝ upload (`signDirectUpload`); route `/avatar` là ngoại lệ duy nhất nhận file (Multer memory ≤ 5MB + magic bytes).
- Mongoose 8: `mongoose.connect(uri, { serverSelectionTimeoutMS })`, không flag cũ, không callback. Giữ Mongoose 8 (xem TASK_DECOMPOSITION 1.2).
- `app.listen(PORT, '127.0.0.1')` — không bind `0.0.0.0`.
- Test tạo app qua `createApp(deps)` để inject auth giả; không import `src/server.ts` trong test.
- Request lặp cùng `clientRequestId`: trả document cũ qua `sendReplay` (200 + `Idempotent-Replayed: true`), không ghi DB, không phát Pusher.

## Hai database (Bonus A2)
- PostgreSQL (Prisma) giữ `users`, `roles`, `user_roles`, `moderation_audit_log`. MongoDB giữ `posts`, `stories`. Không chép dữ liệu qua lại, chỉ tham chiếu bằng uid và `target_id`.
- Không có transaction chung: thao tác kiểm duyệt phải đi qua `createModerationService` (ghi `requested` → sửa MongoDB → ghi kết quả), không gọi thẳng `markVerified`.
- `moderation_audit_log` bị trigger chặn UPDATE, DELETE, TRUNCATE. Test cần nhiều dòng mẫu thì chèn trong transaction rồi rollback.
- SQL thô chỉ viết bằng tagged template `$queryRaw` / `$executeRaw`; không dùng bản `Unsafe` với dữ liệu từ ngoài.
- Phân quyền hỏng thì từ chối (503). Rate limit hỏng thì cho qua kèm log.
- Phát bài mới lên Pusher luôn qua `createDedupedPublisher`, vì route và change stream cùng báo một bài.
- `DATABASE_URL`, `REDIS_URL` không bắt buộc: tính năng mới phải tắt gọn khi thiếu, không làm hỏng đăng bài.

## Hardening (Bonus A4)
- `securityHeaders` đứng đầu chuỗi middleware để response lỗi cũng có header. Không đặt route nào trước nó.
- Origin được gọi API nằm ở `WEB_ORIGIN` (danh sách, Zod kiểm tra). Không dùng `*`, không phản chiếu lại Origin bất kỳ. Thêm method hoặc header mới thì sửa `src/middleware/cors.ts`.
- Route nào lưu `mediaUrl` đều phải gọi `verifyUploadedImage` trước khi ghi: API không thấy byte của ảnh nên hỏi Cloudinary định dạng và dung lượng thật. Không hỏi được thì 503, không lưu.
- Nhận dạng ảnh bằng `sniffImageType` (`src/lib/magicBytes.ts`, dùng chung với web). Không dùng `file.mimetype` để quyết định.
- Route gọi AI phải có đủ: `authGuard`, `createRateLimit(limiter, 'deny')`, Zod giới hạn độ dài, `maxOutputTokens`, huỷ model khi client ngắt kết nối. Đọc `result.stream` của AI SDK, không đọc `textStream` (nó giấu lỗi).
