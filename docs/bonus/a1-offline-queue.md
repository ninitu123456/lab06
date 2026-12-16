# Bonus A1: Optimistic UI, Idempotency & Offline Queue

Đề: Slide 36. Code: [apps/web](../../apps/web), [apps/api](../../apps/api).
Kiểm chứng ngày 2026-12-16 trên Node 24.22: 97 test web, 40 test API và 21 test E2E đều pass; typecheck, lint, build không lỗi.

## Cách hoạt động

```mermaid
stateDiagram-v2
    [*] --> pending: bấm Đăng, ghi bài và ảnh vào IndexedDB
    pending --> syncing: có mạng, mở app, hoặc tới lượt gửi lại
    syncing --> [*]: server trả 201/200, hoặc Pusher báo bài đã lưu
    syncing --> pending: lỗi mạng, còn lượt tự gửi
    syncing --> failed: timeout, HTTP lỗi, hết 5 lượt
    failed --> pending: Thử lại
    failed --> [*]: Huỷ
    pending --> [*]: Huỷ
```

- `pending` hiện card kèm badge "Đang chờ đồng bộ". `syncing` hiện "Đang đăng…". `failed` thì card bị gỡ khỏi feed và form hiện banner lỗi có nút Thử lại, Huỷ.
- `clientRequestId` sinh một lần lúc bấm Đăng và là khoá chính của hàng đợi. Mọi lần gửi lại dùng đúng id đó, nên server nhận ra và không tạo bài thứ hai.
- Lỗi mạng thì app tự gửi lại sau 2, 4, 8, 16 giây. Timeout và lỗi HTTP thì app không tự gửi mà hỏi người dùng.
- Ảnh đã lên Cloudinary thì URL được nhớ lại, lần gửi sau chỉ còn bước lưu bài.
- Mở nhiều tab: Web Locks chỉ cho một tab gửi mỗi bài.

## Yêu cầu → code → bằng chứng

File bằng chứng nằm trong [docs/evidence/bonus-a1-offline-queue/](../evidence/bonus-a1-offline-queue/).

| Yêu cầu (Slide 36) | Code | Bằng chứng |
|---|---|---|
| `useOptimistic` + `clientRequestId` từ `crypto.randomUUID()` | [App.tsx](../../apps/web/src/App.tsx), [PostComposer.tsx](../../apps/web/src/components/PostComposer.tsx), [submission.ts](../../apps/web/src/lib/submission.ts) | E2E "exactly one real card even if Pusher echoes first" |
| Lọc sự kiện Pusher theo `clientRequestId` đang chờ | `settle` trong [outboxEngine.ts](../../apps/web/src/lib/outboxEngine.ts), [useOutbox.ts](../../apps/web/src/hooks/useOutbox.ts) | E2E "a Pusher event for a post that looked failed clears the banner" |
| Không để card kẹt: timeout, rollback, banner, Thử lại | [timeout.ts](../../apps/web/src/lib/timeout.ts), [postSync.ts](../../apps/web/src/lib/postSync.ts), [FailedPosts.tsx](../../apps/web/src/components/FailedPosts.tsx) | [03-timeout-failure-banner.png](../evidence/bonus-a1-offline-queue/03-timeout-failure-banner.png), [04-failure-banner-360px.png](../evidence/bonus-a1-offline-queue/04-failure-banner-360px.png) |
| Bấm dồn dập không tạo bài trùng | `run` trong [outboxEngine.ts](../../apps/web/src/lib/outboxEngine.ts) | E2E "a double click sends one request and creates one post" |
| Unique index, request trùng trả HTTP 200 đã lưu | [Post.ts](../../apps/api/src/models/Post.ts), [idempotency.ts](../../apps/api/src/lib/idempotency.ts) | [mongodb-concurrent-posts.txt](../evidence/bonus-a1-offline-queue/mongodb-concurrent-posts.txt): 10 request song song trên MongoDB thật, 1 document |
| Hàng đợi IndexedDB | [outbox.ts](../../apps/web/src/lib/outbox.ts), [types/outbox.ts](../../apps/web/src/types/outbox.ts) | [indexeddb-outbox.txt](../evidence/bonus-a1-offline-queue/indexeddb-outbox.txt): nội dung DB trước và sau khi có mạng |
| Badge 'Pending Sync' | [PostStream.tsx](../../apps/web/src/components/PostStream.tsx) | [01-pending-sync-badge.png](../evidence/bonus-a1-offline-queue/01-pending-sync-badge.png) |
| Tự gửi khi có sự kiện `online` | `start`, `flush` trong [outboxEngine.ts](../../apps/web/src/lib/outboxEngine.ts) | [02-synced-after-online.png](../evidence/bonus-a1-offline-queue/02-synced-after-online.png), E2E "sent by itself when the connection comes back" |
| WCAG 2.2 AA cho UI mới | Nút ≥ 44px, focus không rơi ra `<body>` | [axe-results.txt](../evidence/bonus-a1-offline-queue/axe-results.txt): 0 vi phạm |

Log đầy đủ: [vitest-web.txt](../evidence/bonus-a1-offline-queue/vitest-web.txt), [vitest-api.txt](../evidence/bonus-a1-offline-queue/vitest-api.txt), [e2e-web.txt](../evidence/bonus-a1-offline-queue/e2e-web.txt), [static-checks.txt](../evidence/bonus-a1-offline-queue/static-checks.txt).

Test E2E được thử ngược: gỡ Web Locks, gỡ `flush` hoặc gỡ timeout thì test tương ứng đỏ. Riêng test hai tab chỉ đỏ 6 trên 15 lần khi gỡ khoá, vì lỗi đó phụ thuộc thời điểm hai tab chạy.

## Chạy lại

```powershell
cd apps\api; npm ci; npm test
cd ..\web; npm ci; npm run typecheck; npm run lint; npm test; npm run build
npx playwright install chromium
npm run test:e2e                                              # 21 test
npx playwright test -c playwright.evidence.config.ts a1       # tạo lại ảnh, indexeddb-outbox.txt, axe-results.txt
```

Thử bằng tay: đăng nhập, mở DevTools → Network → Offline, đăng bài, xem Application → IndexedDB → `lab06-outbox`, rồi chuyển lại No throttling.

## Giới hạn

- Ảnh và E2E dùng Firebase, Cloudinary, Pusher và API giả. Phần chạy với dịch vụ thật là kiểm tra MongoDB ở trên.
- App chưa có service worker nên không tải lại trang được khi offline. Bài chờ vẫn còn và được gửi ở lần mở app sau.
- Hàng đợi áp dụng cho bài viết. Story vẫn đăng trực tiếp như HW1, vì story chỉ sống 24 giờ.
- Huỷ một bài đang gửi không thu hồi được request đã tới server; nếu server kịp lưu thì bài vẫn xuất hiện.
- Khi bài lỗi được Pusher xác nhận là đã lưu, banner tự biến mất nhưng nội dung còn trong form. Bấm Đăng lần nữa cũng không tạo bài trùng.
