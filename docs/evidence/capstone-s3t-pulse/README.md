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

## Ảnh

Chụp ngày 2026-12-20 trên commit `53c6da6` (code ứng dụng), tái tạo bằng `cd capstone/tests/e2e && npm run evidence`
(script: [capstone/tests/e2e/evidence/capture.evidence.ts](../../../capstone/tests/e2e/evidence/capture.evidence.ts), cấu hình [capstone/tests/e2e/playwright.evidence.config.ts](../../../capstone/tests/e2e/playwright.evidence.config.ts)).

- **Ảnh terminal (01–07):** lệnh chạy thật bằng `spawnSync`; stdout và stderr được đưa vào một trang HTML kiểu terminal rồi chụp. Dòng đầu mỗi khối ghi thư mục, thời điểm và lệnh; dòng cuối ghi exit code thật. Riêng ảnh 05 có thêm một khối tóm tắt đọc từ `.lighthouseci/manifest.json` (không có exit code vì không phải lệnh).
- **Ảnh UI (08–17):** bản build preview ở máy, cổng 4176, build với `VITE_E2E_FAKE_AUTH=true` và các biến `VITE_*` khác để rỗng; API mock bằng `mockApi()` và dữ liệu mẫu trong [specs/fixtures.ts](../../../capstone/tests/e2e/specs/fixtures.ts). Mỗi ảnh chỉ được chụp sau khi assert nội dung bằng `getByRole`/`getByLabel` như các spec E2E. Không dùng cổng 4175 vì chính script còn chạy `npm test` (e2e) và `npx lhci autorun`, cả hai cần 4175 với `--strictPort`.
- **Ảnh live / GitHub (19–20):** chỉ mở trang công khai, không đăng nhập, không ký, không tạo dữ liệu.
- Trước khi render, mọi đoạn text (output lệnh, chữ trên trang) đi qua `assertNoSecrets()`; khớp `AIza…`, `PRIVATE KEY`, `api_secret` hoặc `_SECRET=` thì không tạo ảnh. Không có ảnh nào chụp `.env` hay dashboard Vercel/Railway/Sentry/Firebase/Atlas.
- Chạy trong một bản clone ngoài OneDrive (AGENTS.md cấm đặt repo trong thư mục đồng bộ cloud; trong OneDrive Playwright có thể bỏ qua file test mà không báo), nên đường dẫn tuyệt đối trong output là `C:/Users/…/lab06-evidence`. Bản clone không có file `.env`.

| Ảnh | Mô tả | Tiêu chí được chứng minh |
|---|---|---|
| [01-web-quality-gates.png](01-web-quality-gates.png) | `capstone/apps/web`: `npm run typecheck`, `npm run lint`, `npm test` (18 file, 127 test), `npm run build` — exit 0 cả 4 | TS strict, ESLint 0 lỗi, Vitest pass, build production (Scorecard 1, Slide 44) |
| [02-api-quality-gates.png](02-api-quality-gates.png) | `capstone/apps/api`: typecheck, lint, `npm test` (9 file, 52 test) — exit 0 | Express 5 + Bearer guard + signed media có test (Scorecard 2) |
| [03-mcp-audit-quality-gates.png](03-mcp-audit-quality-gates.png) | `capstone/packages/mcp-audit`: typecheck, lint, `npm test` (3 file, 17 test) — exit 0 | MCP Server v2 + ToolLoopAgent có test (Scorecard 3) |
| [04-e2e-playwright.png](04-e2e-playwright.png) | `capstone/tests/e2e`: `npm test` — 31 passed | axe WCAG 2.2 AA ở 7 trang × 2 theme, Reflow 320px, bàn phím, dialog xin phép WebMCP |
| [05-lighthouse.png](05-lighthouse.png) | `npx lhci autorun` (exit 0) + tóm tắt: `/`, `/tracker`, `/agent` đạt 100 ở Performance, Accessibility, Best Practices, SEO | Lighthouse ≥ 95 cả 4 hạng mục (median 3 lần, desktop) |
| [06-forbidden-patterns.png](06-forbidden-patterns.png) | `git grep` 6 mẫu cấm (`ReactDOM.render`, herokuapp, `gridfs-stream`, `maxSteps`, `server.tool(`, `SSEServerTransport`) trong `capstone/apps` — không khớp, exit 1 | Không có API cũ / MCP v1 / URL Heroku (mục "An toàn" của README dự án) |
| [07-live-api-health.png](07-live-api-health.png) | `curl.exe -sS -i https://s3t-pulse.vercel.app/api/health` — `200`, `{"ok":true,"service":"s3t-pulse-api"}`, header `X-Railway-Edge`, CSP, HSTS | Deploy 4 lớp: Vercel rewrite → Railway; header bảo mật |
| [08-home-light.png](08-home-light.png) | Trang chủ desktop, theme sáng (`aria-pressed="false"`) | Landmark, điều hướng, design token sáng |
| [09-home-dark.png](09-home-dark.png) | Cùng trang sau khi bật "Giao diện tối" (`data-theme="dark"`) | Toggle có `aria-pressed`, token tối |
| [10-home-320.png](10-home-320.png) | Trang chủ ở 320 CSS px, `scrollWidth - innerWidth ≤ 0` | WCAG 1.4.10 Reflow, drawer container query |
| [11-dossiers-filter.png](11-dossiers-filter.png) | `/dossiers` gõ "chung ket" → "Hiển thị 1/3 hồ sơ" | Lọc không dấu, view dẫn xuất (Track A) |
| [12-dossier-edit-inline-error.png](12-dossier-edit-inline-error.png) | `/dossier/<OWN_DOSSIER>`: form "Chỉnh sửa hồ sơ", tiêu đề "ab" → lỗi inline, `aria-invalid="true"`, focus ở ô lỗi | Chỉ tác giả thấy form; form state machine + Zod |
| [13-petition-before.png](13-petition-before.png) | `/petition` trước khi ký: 10 / 1.000 chữ ký, nút "Ký tên ủng hộ" | Petition (Track A) |
| [14-petition-signed.png](14-petition-signed.png) | Sau khi ký: "Bạn đã ký ✓", 11 / 1.000; mock ghi nhận đúng 1 lần gọi API ký | 1 chữ ký / tài khoản, cập nhật số ngay |
| [15-tracker.png](15-tracker.png) | `/tracker`: hero "5 trận thua liên tiếp", bảng xếp hạng, dòng Man Dan FC có `aria-current` | Man Dan FC tracker (Track B) |
| [16-agent-read-tool.png](16-agent-read-tool.png) | `/agent`: chạy tool `get_man_dan_crisis` → kết quả có `"currentLosingStreak": 5`, không hỏi xin phép | Tool đọc của WebMCP (Agent 1) |
| [17-agent-consent-dialog.png](17-agent-consent-dialog.png) | Tool `sign_petition` → dialog "Trợ lý AI muốn ký petition thay bạn", focus ở "Từ chối"; sau đó Esc → `USER_DECLINED`, API ký không bị gọi | Tool ghi phải qua dialog xin phép, mặc định an toàn |
| [19-live-home.png](19-live-home.png) | https://s3t-pulse.vercel.app — trang chủ production (chỉ xem) | Bản deploy production chạy |
| [20-github-actions.png](20-github-actions.png) | [S3T Pulse CI/CD](https://github.com/ninitu123456/lab06/actions/workflows/s3t-pulse.yml): run mới nhất (#3) xanh — script kiểm tra qua GitHub API công khai trước khi chụp | CI/CD theo bước xanh (Scorecard 4) |

**Ảnh bị bỏ — 18 (`/reels` có HUD):** máy chụp không có `ffmpeg` trong PATH. Bản ffmpeg duy nhất có sẵn là bản rút gọn đi kèm Playwright (`ms-playwright/ffmpeg-1013`), không có encoder H.264 và filter `testsrc`, nên không tạo được video thử nghiệm 1280×720 60fps. Test 18 vẫn nằm trong script và tự bỏ qua (`test.skip`) khi thiếu ffmpeg; trên máy có ffmpeg, nó tạo video `testsrc` 4 giây trong `test-results` (không commit), mock `GET /api/v2/reels` và `/api/v2/reels/:id` với telemetry từ `generateSampleTelemetry`, tua tới 0.3s rồi chụp `18-reels-hud.png`. HUD Reels vẫn được kiểm bằng Vitest (`hudModel.test.ts`, `telemetry.test.ts` nằm trong 18 file test của ảnh 01) và axe/Reflow ở `/reels` (ảnh 04).

### Xem ảnh

**01 — web: typecheck · lint · test · build**
![01 web quality gates](01-web-quality-gates.png)

**02 — api: typecheck · lint · test**
![02 api quality gates](02-api-quality-gates.png)

**03 — mcp-audit: typecheck · lint · test**
![03 mcp-audit quality gates](03-mcp-audit-quality-gates.png)

**04 — Playwright + axe, 31 test**
![04 e2e playwright](04-e2e-playwright.png)

**05 — Lighthouse CI**
![05 lighthouse](05-lighthouse.png)

**06 — không có mẫu cấm**
![06 forbidden patterns](06-forbidden-patterns.png)

**07 — `/api/health` trên production**
![07 live api health](07-live-api-health.png)

**08 — trang chủ, theme sáng**
![08 home light](08-home-light.png)

**09 — trang chủ, theme tối**
![09 home dark](09-home-dark.png)

**10 — trang chủ ở 320px**
![10 home 320px](10-home-320.png)

**11 — lọc hồ sơ "chung ket"**
![11 dossiers filter](11-dossiers-filter.png)

**12 — form chỉnh sửa, lỗi inline**
![12 dossier edit inline error](12-dossier-edit-inline-error.png)

**13 — petition trước khi ký**
![13 petition before](13-petition-before.png)

**14 — petition sau khi ký**
![14 petition signed](14-petition-signed.png)

**15 — Man Dan FC tracker**
![15 tracker](15-tracker.png)

**16 — WebMCP: tool đọc**
![16 agent read tool](16-agent-read-tool.png)

**17 — WebMCP: dialog xin phép**
![17 agent consent dialog](17-agent-consent-dialog.png)

**19 — production, trang chủ**
![19 live home](19-live-home.png)

**20 — GitHub Actions**
![20 github actions](20-github-actions.png)
