# Bonus A4: Security, Magic-Byte Sniffing & INP Hardening

Đề: Slide 39. Code: [apps/api](../../apps/api), [apps/web](../../apps/web), [packages/image-signature](../../packages/image-signature).
Kiểm chứng ngày 2026-12-17: 137 test API, 121 test web, 64 test E2E, 16 test chữ ký ảnh đều pass; axe 0 vi phạm trên 7 màn hình ở cả hai theme; Lighthouse Accessibility 100 ở cả hai theme.

> **Chưa chạy với Gemini thật.** Máy này không có `GOOGLE_GENERATIVE_AI_API_KEY`. Phần gợi ý mô tả đã được test bằng AI SDK thật nối tới model giả và server giả. Cách bật nằm ở mục [Bật gợi ý mô tả bằng AI](#bật-gợi-ý-mô-tả-bằng-ai).

## File giả ảnh bị chặn ở đâu

Ảnh bài viết đi thẳng từ trình duyệt lên Cloudinary nên API không có byte nào để đọc. Vì vậy có hai bước kiểm tra:

```mermaid
sequenceDiagram
    participant W as Trình duyệt
    participant A as API
    participant C as Cloudinary
    W->>W: đọc 12 byte đầu của file
    Note over W: virus.exe đổi tên thành anh.jpg: dừng ở đây
    W->>A: xin chữ ký (loại ảnh thật, dung lượng)
    A-->>W: chữ ký
    W->>C: tải ảnh lên
    W->>A: lưu bài { caption, mediaUrl }
    A->>C: file này thật ra là gì?
    C-->>A: format, bytes
    Note over A: không phải jpg, png, webp, hoặc quá 5MB: 400<br/>Cloudinary không trả lời: 503, không lưu
    A-->>W: 201
```

Bước ở trình duyệt để báo lỗi sớm. Người gọi thẳng API bỏ qua được bước đó, nên bước quyết định nằm ở API.

## Chữ của AI được vẽ khi nào

Model gửi khoảng 200 đoạn chữ mỗi giây, màn hình chỉ vẽ 60 lần. [frameBatcher.ts](../../apps/web/src/lib/frameBatcher.ts) gom các đoạn lại, cập nhật React một lần mỗi khung hình bằng `requestAnimationFrame`, và bọc trong `startTransition` để phím gõ được xử lý trước.

Đo INP bằng phím thật, CPU chậm 4 lần, trung vị 5 lần chạy ([inp.txt](../evidence/bonus-a4-hardening/inp.txt)):

| Nơi đặt state | `setState` mỗi đoạn | Gom theo khung hình | Số lần React cập nhật trên 100 đoạn |
|---|---|---|---|
| Trong component gợi ý (cách app đang làm) | 16 ms | 16 ms | 84 → 28 |
| Ở component cha của bảng tin 300 bài (lỗi thiết kế hay gặp) | 80 ms | 24 ms | 9 → 4 |

Đọc kết quả: trong app này INP vốn đã thấp vì mỗi lần cập nhật chỉ vẽ lại một đoạn chữ; gom giảm hai phần ba số lần cập nhật nhưng không đổi INP. Việc gom chỉ làm INP giảm rõ khi mỗi lần vẽ tốn kém. App dùng cả hai cách: state đặt trong component nhỏ nhất, và có gom.

## Yêu cầu → code → bằng chứng

File bằng chứng nằm trong [docs/evidence/bonus-a4-hardening/](../evidence/bonus-a4-hardening/).

| Yêu cầu (Slide 39) | Code | Bằng chứng |
|---|---|---|
| Magic byte JPEG, PNG, WebP; không tin `file.mimetype` | [image-signature](../../packages/image-signature/src/index.ts), [mediaUpload.ts](../../apps/web/src/lib/mediaUpload.ts), [uploadedImage.ts](../../apps/api/src/lib/uploadedImage.ts) | [magic-bytes.txt](../evidence/bonus-a4-hardening/magic-bytes.txt), [04-disguised-exe-blocked.png](../evidence/bonus-a4-hardening/04-disguised-exe-blocked.png), [disguised-file.e2e.ts](../../apps/web/e2e/disguised-file.e2e.ts): không có request nào rời trình duyệt |
| CSP, HSTS preload, nosniff | [securityHeaders.ts](../../apps/api/src/middleware/securityHeaders.ts) | [headers.txt](../evidence/bonus-a4-hardening/headers.txt): đủ header cả khi 400, 401, 404 |
| CORS allowlist | [cors.ts](../../apps/api/src/middleware/cors.ts), `WEB_ORIGIN` trong [env.ts](../../apps/api/src/env.ts) | [cors.txt](../evidence/bonus-a4-hardening/cors.txt): origin lạ nhận 403 |
| Gom token AI khi stream | [captions.ts](../../apps/api/src/routes/captions.ts), [frameBatcher.ts](../../apps/web/src/lib/frameBatcher.ts), [CaptionSuggestion.tsx](../../apps/web/src/components/CaptionSuggestion.tsx) | [caption-stream.txt](../evidence/bonus-a4-hardening/caption-stream.txt), [inp.txt](../evidence/bonus-a4-hardening/inp.txt) |
| Tương phản ≥ 4.5:1 ở dark theme | Token trong [index.css](../../apps/web/src/index.css), [useTheme.ts](../../apps/web/src/hooks/useTheme.ts) | [axe-results.txt](../evidence/bonus-a4-hardening/axe-results.txt), [02-feed-dark.png](../evidence/bonus-a4-hardening/02-feed-dark.png), [lighthouse-scores.txt](../evidence/bonus-a4-hardening/lighthouse-scores.txt) |
| Touch target ≥ 44×44 | [App.css](../../apps/web/src/App.css) | [targets.e2e.ts](../../apps/web/e2e/targets.e2e.ts): đo mọi nút và ô nhập ở 320 px và 1280 px |
| Vòng focus rõ, không bẫy bàn phím | `--focus-ring`, [useSessionFocus.ts](../../apps/web/src/hooks/useSessionFocus.ts) | [keyboard.e2e.ts](../../apps/web/e2e/keyboard.e2e.ts): Tab, Shift+Tab, Esc trên trang và từng hộp thoại; [03-dialog-focus-ring-dark.png](../evidence/bonus-a4-hardening/03-dialog-focus-ring-dark.png) |

Log đầy đủ: [vitest.txt](../evidence/bonus-a4-hardening/vitest.txt), [playwright.txt](../evidence/bonus-a4-hardening/playwright.txt), [static-checks.txt](../evidence/bonus-a4-hardening/static-checks.txt).

Lỗi có sẵn trong app được tìm ra và sửa khi làm bài này: vòng focus chỉ tương phản 2.15:1, focus rơi mất khi đăng nhập hoặc đăng xuất, nhãn nút Thích không chứa chữ đang hiện, JSON hỏng làm API trả 500 thay vì 400.

## Bật gợi ý mô tả bằng AI

1. Tạo key ở <https://aistudio.google.com/apikey>.
2. Mở `apps/api/.env`, thêm dòng `GOOGLE_GENERATIVE_AI_API_KEY=<key>`. Cần có cả `REDIS_URL` (chạy `npm run db:up`).
3. Khởi động lại API. Đăng nhập, viết ít nhất 10 ký tự vào ô Mô tả, bấm "Gợi ý mô tả bằng AI".

Thiếu key hoặc thiếu Redis thì nút này báo tính năng đang tắt, phần còn lại của app không bị ảnh hưởng. Mỗi người được 10 lượt mỗi phút (`CAPTION_LIMIT_PER_MINUTE`).

## Chạy kiểm chứng

```powershell
cd apps\api; npm ci; npm test
cd ..\web; npm ci; npx playwright install chromium
npm test; npm run test:e2e       # gồm axe hai theme, touch target, bàn phím, INP
npm run lighthouse               # cả hai theme, ghi vào node_modules\.lighthouse
npm run evidence -- a4           # tạo lại ảnh, axe-results.txt, inp.txt
```

## Khi gặp lỗi

| Hiện tượng | Nguyên nhân và cách xử lý |
|---|---|
| Đăng bài báo HTTP 403 ở máy dev | Trang đang mở ở cổng khác 5173. Thêm địa chỉ đó vào `WEB_ORIGIN` trong `apps/api/.env`, cách nhau bằng dấu phẩy |
| Đăng bài báo HTTP 503 | API không hỏi được Cloudinary: sai `CLOUDINARY_API_SECRET`, mất mạng, hoặc hết lượt gọi Admin API trong giờ. Bấm Thử lại sau |
| Nút gợi ý báo "đang tắt" | Thiếu `GOOGLE_GENERATIVE_AI_API_KEY` hoặc `REDIS_URL` |

## Giới hạn

- Magic byte chỉ chứng minh file bắt đầu như một ảnh, không phải toàn bộ file là ảnh sạch. Lớp chặn thứ hai là Cloudinary: ảnh được giải mã ở đó và `allowed_formats` nằm trong chữ ký.
- Mỗi bài mới tốn một lượt Admin API của Cloudinary, gói miễn phí giới hạn số lượt mỗi giờ.
- `preload` trong HSTS chỉ có hiệu lực sau khi chủ tên miền đăng ký ở hstspreload.org. App chưa được triển khai trên tên miền riêng nên chưa đăng ký.
- `apps/web` chưa được triển khai nên CSP cho trang HTML chưa có; CSP ở đây là của API. Khi triển khai, làm như [vercel.json](../../apps/mandan-tracker/vercel.json) của `apps/mandan-tracker`.
- Số INP đo trên một máy với CPU làm chậm, dùng để so hai cách làm, không thay cho số liệu từ người dùng thật.
- Chưa thử với trình đọc màn hình thật (NVDA, VoiceOver).
