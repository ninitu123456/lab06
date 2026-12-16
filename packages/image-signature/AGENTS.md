# AGENTS.md — packages/image-signature (Bonus A4)

Nhận biết JPEG, PNG, WebP từ các byte đầu file. `apps/web` và `apps/api` dùng chung một bản này.

## Commands
- `npm run typecheck` · `npm run lint` · `npm test`

## Local rules
- Không phụ thuộc gì lúc chạy, không dùng API riêng của Node hay của trình duyệt: code này chạy ở cả hai nơi.
- Hai app import thẳng file nguồn, không có bước build: `apps/api/src/lib/magicBytes.ts` và `apps/web/src/lib/imageFile.ts`. Nơi khác trong app đi qua hai file đó.
- Thêm định dạng mới phải sửa cùng lúc: chữ ký ở đây, `ALLOWED_MEDIA_TYPES` ở cả hai app, `ALLOWED_FORMATS` trong `apps/api/src/lib/cloudinary.ts`.
- Không nhận SVG: file SVG chứa được script.
