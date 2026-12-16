# Homework 1: Media Social Platform #JusticeForHimassTanVuu

Đề: Slide 19 (đặc tả) và Slide 30 (code contract). Code: [apps/web](../../apps/web), [apps/api](../../apps/api).
Kiểm chứng ngày 2026-12-16 trên Node 24.22: 34 test API, 37 test web, 13 test E2E đều pass; typecheck, lint và build không lỗi.

## Kiến trúc

```mermaid
sequenceDiagram
    participant U as React 19
    participant A as Express 5
    participant C as Cloudinary
    participant M as MongoDB
    participant P as Pusher
    U->>U: useOptimistic thêm card "Đang đăng…"
    U->>A: POST /api/v2/media/sign (Bearer, mimeType, size)
    A-->>U: chữ ký, ttl 3600
    U->>C: FormData + ảnh (XHR, có tiến độ)
    C-->>U: secure_url
    U->>A: POST /api/v2/posts { caption, mediaUrl, clientRequestId }
    A->>M: lưu (unique authorUid + clientRequestId)
    A->>P: posts/inserted
    P-->>U: bài mới (bỏ qua nếu trùng _id)
    A-->>U: 201, hoặc 200 nếu id đã dùng
```

- Ảnh đi thẳng từ trình duyệt lên Cloudinary, không qua Express. Lý do bỏ GridFS: [ADR-001](../exercise-1.1-storage-architecture.md).
- `clientRequestId` có hai việc: server dùng để không lưu trùng, client dùng để gỡ card tạm khi bài thật về. Bấm lại cùng nội dung sau khi lỗi thì id được giữ nguyên.
- Pusher lỗi không làm request thất bại: bài đã lưu thì API vẫn trả 201 và ghi log lỗi.
- Story có `expiresAt` = lúc đăng + 24 giờ. TTL index xoá document; query và client cũng lọc story hết hạn vì MongoDB chỉ dọn khoảng 60 giây một lần.

## Yêu cầu → code → bằng chứng

Các file bằng chứng nằm trong [docs/evidence/hw1-media-social/](../evidence/hw1-media-social/).

| Yêu cầu (Slide 19, 30) | Code | Bằng chứng |
|---|---|---|
| React 19 `createRoot`, TypeScript strict | [main.tsx](../../apps/web/src/main.tsx) | [static-checks.txt](../evidence/hw1-media-social/static-checks.txt) |
| Zod cho mọi input | [apps/web/src/types](../../apps/web/src/types), [schemas.ts](../../apps/api/src/lib/schemas.ts) | [vitest-api.txt](../evidence/hw1-media-social/vitest-api.txt): các ca 400 |
| Stories carousel | [StoriesCarousel.tsx](../../apps/web/src/components/StoriesCarousel.tsx), [stories.ts](../../apps/api/src/routes/stories.ts) | [01-feed-stories.png](../evidence/hw1-media-social/01-feed-stories.png), [02-story-viewer-keyboard.png](../evidence/hw1-media-social/02-story-viewer-keyboard.png) |
| Card WCAG 2.2 AA: `<button>`, `aria-pressed`, key `_id` | [EvidencePostCard.tsx](../../apps/web/src/components/EvidencePostCard.tsx), [PostStream.tsx](../../apps/web/src/components/PostStream.tsx) | [axe-results.txt](../evidence/hw1-media-social/axe-results.txt): 0 vi phạm trên 3 màn hình |
| 0 console warning | [fixtures.ts](../../apps/web/e2e/fixtures.ts) bắt cả `error` và `warning` | [e2e-web.txt](../evidence/hw1-media-social/e2e-web.txt) |
| Upload `FormData`, thanh tiến độ | [mediaUpload.ts](../../apps/web/src/lib/mediaUpload.ts) | [vitest-web.txt](../evidence/hw1-media-social/vitest-web.txt): `uploadToCloudinary` |
| Optimistic update | [App.tsx](../../apps/web/src/App.tsx), [PostComposer.tsx](../../apps/web/src/components/PostComposer.tsx) | [03-optimistic-card.png](../evidence/hw1-media-social/03-optimistic-card.png) |
| Delta-sync Pusher, cleanup, không trùng | [useSocialFeed.ts](../../apps/web/src/hooks/useSocialFeed.ts), [realtime.ts](../../apps/web/src/lib/realtime.ts) | E2E "exactly one real card even if Pusher echoes first" |
| Express 5, Mongoose 8, `timestamps`, index `{ createdAt: 1 }` | [Post.ts](../../apps/api/src/models/Post.ts) | `models.test.ts` trong [vitest-api.txt](../evidence/hw1-media-social/vitest-api.txt) |
| `POST /api/v2/media/sign`, `ttl: 3600` | [media.ts](../../apps/api/src/routes/media.ts), [cloudinary.ts](../../apps/api/src/lib/cloudinary.ts) | Test "returns ttl: 3600" |
| Firebase Bearer, sai hoặc thiếu token → 401 | [auth.ts](../../apps/api/src/middleware/auth.ts) | Các test 401 |
| 0 GridFS, 0 `herokuapp.com` | Luật chặn trong [ci.yml](../../.github/workflows/ci.yml) | Job `governance` trên CI |

Khác với code mẫu Slide 30: route là `/api/v2/media/sign` theo Slide 19 (Slide 30 ghi `/sign-cloudinary`), và chữ ký bao gồm thêm `allowed_formats` để client không đổi được định dạng file.

## Chạy lại

```powershell
cd apps\api; npm ci; npm run typecheck; npm run lint; npm test
cd ..\web; npm ci; npm run typecheck; npm run lint; npm test; npm run build
npx playwright install chromium
npm run test:e2e                                              # 13 test
npx playwright test -c playwright.evidence.config.ts hw1      # tạo lại ảnh và axe-results.txt
```

Chạy ngoài thư mục OneDrive. OneDrive đổi file đã đồng bộ thành reparse point, Playwright coi đó là symlink và bỏ qua file test mà không báo lỗi. Nếu số test ít hơn 13 thì đã gặp tình huống này.

## Giới hạn

- Ảnh 01–03 và E2E dùng Firebase, Cloudinary, Pusher giả. Trong ảnh 03, tiến độ đứng ở 0% vì request upload bị giữ lại để chụp; phần trăm tăng dần được kiểm tra bằng unit test.
- Chưa có ảnh đăng bài với Firebase, Cloudinary và Pusher thật.
- [05-mongodb-indexes.png](../evidence/hw1-media-social/05-mongodb-indexes.png) lấy từ MongoDB thật ở máy, index do model của app tạo ra.
- Nút Thích và Xác minh chỉ lưu trạng thái trên trình duyệt, giống code mẫu Slide 30.
