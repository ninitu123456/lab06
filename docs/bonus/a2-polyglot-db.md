# Bonus A2: PostgreSQL + MongoDB Polyglot Bridge

Đề: Slide 37. Code: [apps/api](../../apps/api), [docker-compose.yml](../../docker-compose.yml).
Kiểm chứng ngày 2026-12-17 trên Node 24.22: 70 unit test, 30 integration test trên PostgreSQL 17, Redis 7 và MongoDB replica set thật; typecheck, lint không lỗi.

## Dữ liệu nào ở đâu

```mermaid
flowchart LR
    web[apps/web] -->|Bearer token| api[apps/api<br/>Express 5]
    api -->|users, roles, user_roles| pg[(PostgreSQL 17)]
    api -->|moderation_audit_log<br/>chỉ ghi thêm| pg
    api -->|posts, stories| mongo[(MongoDB 8)]
    api -->|bộ đếm lượt ký upload| redis[(Redis 7)]
    mongo -->|change stream fullDocument| api
    api -->|posts/inserted, posts/updated| pusher[Pusher]
    pusher --> web
```

PostgreSQL và Redis không bắt buộc. Thiếu `DATABASE_URL` thì route kiểm duyệt trả 503, thiếu `REDIS_URL` thì không giới hạn lượt ký. Đăng bài và xem feed vẫn chạy như Homework 1.

## Xác minh bài: một thao tác, hai database

PostgreSQL và MongoDB không có transaction chung, nên thứ tự ghi được chọn để nhật ký không bao giờ thiếu:

```mermaid
sequenceDiagram
    participant M as Moderator
    participant A as API
    participant P as PostgreSQL
    participant D as MongoDB
    M->>A: POST /api/v2/posts/:id/verify
    A->>P: có vai trò moderator không?
    A->>P: ghi "requested"
    Note over A,P: lỗi ở đây: trả 503, bài chưa bị đụng tới
    A->>D: đánh dấu bài, kèm correlationId
    A->>P: ghi "completed"
    A-->>M: 200
    Note over A,P: sập giữa chừng: reconcile đọc correlationId<br/>trong MongoDB rồi ghi bù "completed" hoặc "failed"
```

`reconcile` chạy lúc server khởi động và mỗi 60 giây.

## Yêu cầu → code → bằng chứng

File bằng chứng nằm trong [docs/evidence/bonus-a2-polyglot-db/](../evidence/bonus-a2-polyglot-db/).

| Yêu cầu (Slide 37) | Code | Bằng chứng |
|---|---|---|
| `users`, `roles`, `user_roles` chuẩn hoá, khoá ngoại có index | [schema.prisma](../../apps/api/prisma/schema.prisma), [userRepository.ts](../../apps/api/src/repositories/userRepository.ts), [requireRole.ts](../../apps/api/src/middleware/requireRole.ts) | [02-prisma-studio-schema.png](../evidence/bonus-a2-polyglot-db/02-prisma-studio-schema.png), [03-psql-tables-indexes.png](../evidence/bonus-a2-polyglot-db/03-psql-tables-indexes.png) |
| Audit log bất biến, chỉ ghi thêm | Trigger trong [migration.sql](../../apps/api/prisma/migrations/20261216182521_moderation_audit_log/migration.sql) | [04-psql-append-only.png](../evidence/bonus-a2-polyglot-db/04-psql-append-only.png): chủ bảng chạy UPDATE, DELETE, TRUNCATE đều bị từ chối |
| INSERT tham số hoá | `append` trong [auditLogRepository.ts](../../apps/api/src/repositories/auditLogRepository.ts) | [auditLog.itest.ts](../../apps/api/test/integration/auditLog.itest.ts): chuỗi SQL injection được lưu nguyên văn |
| Index kép `(target_id, action_timestamp)` | [schema.prisma](../../apps/api/prisma/schema.prisma) | [psql-append-only.txt](../evidence/bonus-a2-polyglot-db/psql-append-only.txt): `EXPLAIN` dùng đúng index này |
| Posts ở MongoDB, index `createdAt`, chống trùng `clientRequestId` | [Post.ts](../../apps/api/src/models/Post.ts) | Có từ HW1, Bonus A1: [mongodb-concurrent-posts.txt](../evidence/bonus-a1-offline-queue/mongodb-concurrent-posts.txt) |
| Change stream `fullDocument` → Pusher | [changeStream.ts](../../apps/api/src/realtime/changeStream.ts), [dedupedPublisher.ts](../../apps/api/src/realtime/dedupedPublisher.ts) | [moderation-flow.txt](../evidence/bonus-a2-polyglot-db/moderation-flow.txt): mỗi bài mới có đúng 1 sự kiện |
| Redis sliding window `INCR` + `EXPIRE` cho `/api/v2/media/sign` | [rateLimiter.ts](../../apps/api/src/lib/rateLimiter.ts), [rateLimit.ts](../../apps/api/src/middleware/rateLimit.ts) | [05-rate-limit-429.png](../evidence/bonus-a2-polyglot-db/05-rate-limit-429.png); 100 request cùng lúc chỉ 10 được qua khi giới hạn là 10 |
| Chạy lại được ở CI | Job `integration` trong [ci.yml](../../.github/workflows/ci.yml) | [06-github-actions.png](../evidence/bonus-a2-polyglot-db/06-github-actions.png) |

Log đầy đủ: [vitest-api.txt](../evidence/bonus-a2-polyglot-db/vitest-api.txt), [vitest-integration.txt](../evidence/bonus-a2-polyglot-db/vitest-integration.txt), [static-checks.txt](../evidence/bonus-a2-polyglot-db/static-checks.txt).

## Khi có sự cố

| Sự cố | Điều xảy ra |
|---|---|
| PostgreSQL tắt | Đăng bài vẫn chạy. Xác minh bài trả 503, không bao giờ mặc định cho qua |
| Redis tắt hoặc đứng hình | Vẫn ký upload, có log. Request chờ thêm tối đa khoảng 0,5 giây |
| MongoDB không phải replica set | Server ghi log và chỉ phát Pusher từ route |
| Change stream đứt | Tự mở lại từ vị trí cuối cùng. Trong lúc đó route vẫn phát Pusher |
| Pusher lỗi ở lần phát đầu | Bên báo sau (route hoặc change stream) phát lại |

## Chạy lại

Cần Docker Desktop, và MongoDB ở `127.0.0.1:27017` chạy dạng replica set.

```powershell
cd apps\api; npm ci
npm run db:up                 # PostgreSQL + Redis bằng docker compose, chỉ nghe 127.0.0.1
npm run db:migrate; npm run db:seed
npm test                      # 70 test, không cần database
npm run test:integration      # 30 test, dựng lại database lab06_test mỗi lần chạy
npm run evidence              # tạo lại moderation-flow.txt, rate-limit-429.txt
npm run db:studio             # xem bảng
```

Cấp quyền kiểm duyệt: người đó đăng nhập app một lần, rồi chạy `npm run role:grant -- <email hoặc uid> moderator`.

## Giới hạn

- Firebase và Pusher được giả trong test và log bằng chứng. PostgreSQL, MongoDB, Redis là thật.
- Nút "Xác minh" trên web vẫn chỉ đổi trạng thái trên trình duyệt, chưa gọi `/verify`. Web cũng chưa nghe sự kiện `posts/updated`.
- Trigger chặn mọi câu lệnh sửa, xoá, nhưng chủ bảng vẫn gỡ được trigger. Production nên cho app dùng một role chỉ có quyền INSERT và SELECT.
- Cửa sổ trượt là số xấp xỉ: lượt cũ giảm dần theo thời gian. Không ai dồn được gấp đôi giới hạn một lúc, nhưng tổng trong 60 giây bất kỳ vẫn có thể vượt 20.
- Vị trí đọc change stream chỉ nằm trong bộ nhớ. Bài được ghi thẳng vào MongoDB lúc API đang tắt sẽ không có sự kiện Pusher, nhưng vẫn hiện khi tải lại feed.
- Chạy nhiều bản API cùng lúc thì mỗi bản phát một sự kiện. Web lọc trùng theo `_id` nên feed không hiện hai bài.
- `npm audit` báo 3 lỗi mức high trong công cụ dòng lệnh `prisma` và 2 lỗi critical của `mongodb`/`mongoose` đã có từ trước. Sửa nhóm sau cần nâng major, quy tắc của lab không cho phép.
