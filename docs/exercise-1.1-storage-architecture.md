# Exercise 1.1 — Replacing Legacy GridFS with Presigned Storage

> Vì sao `gridfs-stream` bị loại bỏ và app production năm 2026 upload media trực tiếp lên object storage (Cloudinary / R2 / S3) như thế nào.

## 1. Vì sao GridFS thất bại khi scale

| Vấn đề | Legacy (Lab 6 cũ) | Hệ quả |
|---|---|---|
| Hệ sinh thái bị bỏ rơi | `gridfs-stream` ngừng phát triển, không tương thích MongoDB Driver v6 | App crash khi nâng Mongoose 8 / Driver v6 |
| Phân mảnh binary | File bị cắt thành các chunk BSON 255KB lưu trong `fs.chunks` | Bão hoà connection pool, phình working set RAM của MongoDB, query chậm |
| Binary đi xuyên Node | Multer giữ file trong RAM/disk của Express rồi mới ghi xuống DB | Tốn RAM và băng thông server, dễ bị DoS bằng file lớn |
| Không có Edge CDN | Ảnh được stream từ DB qua route Express | Không cache được ở edge, không resize/thumbnail on-the-fly, tốn băng thông |
| URL chết | Frontend gọi `*.herokuapp.com` (Heroku free dyno đã ngừng) | Request lỗi ngay khi chạy |

**Kết luận:** MongoDB dùng để lưu **metadata** (ai đăng, caption, URL), không phải để lưu **binary**.

## 2. Kiến trúc 2026: Direct Upload 3 bước

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser (React 19)
    participant API as Express 5 API
    participant C as Cloudinary (Object Storage + CDN)
    participant DB as MongoDB 8

    Note over B: Validate trước bằng Zod:<br/>MIME ∈ {jpeg, png, webp}, size ≤ 5MB
    B->>API: (1) POST /api/v2/media/sign<br/>Authorization: Bearer <Firebase ID token><br/>{ mimeType, size }
    API->>API: Verify token (401 nếu sai)<br/>Zod parse (400 nếu sai)<br/>Ký { folder, timestamp, allowed_formats } bằng API Secret
    API-->>B: { cloudName, apiKey, timestamp, signature, folder, allowedFormats }
    B->>C: (2) POST /v1_1/{cloudName}/image/upload<br/>native FormData: file + tham số đã ký
    C->>C: Kiểm tra chữ ký + timestamp (≤ 1 giờ) + định dạng
    C-->>B: { secure_url, public_id, bytes, format }
    B->>API: (3) POST /api/v2/posts<br/>Bearer token + JSON { caption, mediaUrl: secure_url }
    API->>DB: Post.create({ authorUid, username, caption, mediaUrl })
    API-->>B: 201 Post (Zod PostSchema)
    API--)B: Pusher "inserted" (delta, dedupe theo _id)
```

| Bước | Ai gọi ai | Dữ liệu | Binary đi qua Express? |
|---|---|---|---|
| 1. Pre-signed request | Browser → Express | `{ mimeType, size }` (vài chục byte) | ❌ |
| 2. Direct binary transport | Browser → Cloudinary | File + chữ ký | ❌ (đi thẳng lên storage) |
| 3. Metadata persistence | Browser → Express → MongoDB | `{ caption, mediaUrl }` | ❌ |

## 3. Hợp đồng dữ liệu (Zod — `apps/web/src/types/media.ts`)

| Schema | Dùng ở | Ràng buộc chính |
|---|---|---|
| `SignRequestSchema` | Bước 1 request | `mimeType` ∈ jpeg/png/webp, `size` ≤ 5MB |
| `SignResponseSchema` | Bước 1 response | Có `signature`, `timestamp`, `folder`, `allowedFormats`; **không** có API Secret |
| `CloudinaryUploadResultSchema` | Bước 2 response | `secure_url` là URL hợp lệ |
| `CreatePostSchema` | Bước 3 request | `caption` 1–500 ký tự, `mediaUrl` là URL |

## 4. Vì sao chữ ký ngắn hạn chặn được việc ghi tuỳ ý

1. **Secret chỉ nằm ở server:** chữ ký = băm (SHA-1/SHA-256) của chuỗi tham số đã sắp xếp + API Secret. Client chỉ nhận chữ ký, không thể tự tạo chữ ký mới.
2. **Tham số bị khoá:** `folder`, `timestamp`, `allowed_formats` nằm trong chữ ký. Client đổi bất kỳ giá trị nào (ví dụ upload vào folder khác, hoặc upload `.exe`) thì Cloudinary sẽ từ chối.
3. **Hết hạn nhanh:** Cloudinary từ chối chữ ký có `timestamp` cũ hơn 1 giờ, nên chữ ký bị lộ cũng không dùng lại lâu được (chống replay).
4. **Chỉ user đã xác thực mới xin được chữ ký:** route ký được bảo vệ bằng Firebase Bearer token, thiếu hoặc sai token thì trả 401.
5. **Kiểm tra 2 tầng:** client chặn MIME và kích thước trước khi gửi (UX), server kiểm tra lại bằng Zod (bảo mật thật, trả 400).
6. **Server không nhận binary:** không có endpoint nào nhận file lớn, nên không bị DoS bằng multipart và không tốn RAM.

## 5. ADR-001: Chọn Cloudinary làm object storage

| Tiêu chí | Cloudinary (chọn) | Cloudflare R2 |
|---|---|---|
| Kích hoạt | Free, không cần thẻ | Cần thẻ thanh toán |
| Cơ chế ký | Signed upload params (`api_sign_request`) — Slide 30 | Presigned PUT URL (S3 SDK) — Slide 25 |
| CDN + transform | Có sẵn (resize, `f_auto`, `q_auto`) | CDN có, transform phải tự làm |
| Tiến độ upload | XHR multipart POST | XHR PUT |

**Quyết định:** dùng Cloudinary signed upload. Nếu sau này đổi sang R2, chỉ phải thay Bước 1 (server trả presigned PUT URL) và Bước 2 (PUT binary); Bước 3 và MongoDB giữ nguyên.

## 6. Tóm tắt 60 giây (Live Defense — Phase 1)

> GridFS cắt file thành chunk 255KB nhét vào MongoDB: tốn connection pool, tốn RAM, không có CDN, và `gridfs-stream` đã chết trên Driver v6. Kiến trúc mới gồm 3 bước. Một, client đã đăng nhập xin chữ ký từ Express, chỉ gửi MIME và kích thước. Server kiểm tra token, kiểm tra Zod, rồi ký `folder`, `timestamp`, `allowed_formats` bằng API Secret, và secret không bao giờ rời server. Hai, trình duyệt upload thẳng lên Cloudinary; đổi bất kỳ tham số nào thì chữ ký sai, quá 1 giờ thì hết hạn, nên không ai ghi tuỳ ý được. Ba, client gửi JSON nhẹ gồm caption và CDN URL để lưu vào MongoDB, và Pusher phát delta cho các client khác. Server không bao giờ chạm vào binary.