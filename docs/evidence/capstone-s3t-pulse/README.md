# Bằng chứng — Mini project S3T Pulse

Kiểm chứng ngày 2026-12-20 trên commit `d4f77c1` (code) và bản deploy production. Không có ảnh chụp `.env` hay giá trị secret.

## Production

| Kiểm tra | Kết quả |
|---|---|
| Web | https://s3t-pulse.vercel.app — Vercel project `s3t-pulse`, Root Directory `capstone/apps/web` |
| API qua rewrite | `GET https://s3t-pulse.vercel.app/api/health` → `200 {"ok":true,"service":"s3t-pulse-api"}` (header `x-railway-edge` chứng minh request đi qua Railway) |
| Railway `pulse-api` | Deploy SUCCESS, region Southeast Asia; log: `[pulse-api] MongoDB connected`, `[pulse-api] listening on http://0.0.0.0:8080`, không có `change stream stopped` (Atlas replica set) |
| Header bảo mật | CSP chỉ mở Firebase, Pusher, Cloudinary, Sentry; `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS |

## CI/CD — [S3T Pulse CI/CD](https://github.com/ninitu123456/lab06/actions/workflows/s3t-pulse.yml)

| Job | Nội dung | Kết quả |
|---|---|---|
| `pulse · web` / `api` / `mcp-audit` | `npm ci`, typecheck, lint, Vitest (+ build cho web) | xanh |
| `pulse · Playwright + axe` | 31 test trên bản build thật, API mock | xanh |
| `pulse · Lighthouse CI (>= 95)` | 3 trang × 3 lần, desktop; link báo cáo public in trong log | xanh |
| `pulse · deploy web to Vercel` | `vercel pull/build/deploy --prebuilt --prod`, upload source map ẩn lên Sentry | xanh |
| `pulse · smoke test` | `/`, `/llms.txt`, `/api/health` trên domain production | xanh |

## Test ở máy (Windows, Node 24)

| Package | Lệnh | Kết quả |
|---|---|---|
| `capstone/apps/web` | `npm test` | 18 file, 127 test pass |
| `capstone/tests/e2e` | `npm test` | 31/31 pass (lần đầu 30/31: phát hiện tràn ngang 320px ở form hồ sơ — Entry #67) |
| `capstone/packages/mcp-audit` | `npm test` | 17/17 pass; 3 tool audit báo PASSED trên chính `capstone/apps` |

## Những gì bộ test chứng minh

- **Bearer guard:** route ghi không có token → 401; người khác sửa/xoá → 403; body có `authorUid` → 400 (mass assignment).
- **Magic bytes:** file `.exe` đổi đuôi `.jpg` bị chặn ở web (trước khi gọi mạng) và ở API.
- **Petition:** 5 request đồng thời của cùng một người → đúng 1 chữ ký (201) và 4 lần 409.
- **WebMCP:** Esc / "Từ chối" → `USER_DECLINED`, API ký không bị gọi; `button.click()` từ script không duyệt được (`isTrusted`); chỉ click thật mới ký.
- **MCP agent:** tối đa 15 bước với model chạy vô hạn; `applyPatch` không ghi file khi chưa duyệt hoặc bị từ chối; chặn `../`, `.env`, `package.json`.
- **a11y:** 7 trang × 2 theme × axe WCAG 2.2 AA = 0 vi phạm; không cuộn ngang ở 320px; skip link, drawer Esc trả focus, đổi trang đưa focus về `<main>`.