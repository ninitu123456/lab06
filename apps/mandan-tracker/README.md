# Man Dan FC Crisis & Table Tracker (Lab 6 · Homework 3)

**Live:** https://lab06-two.vercel.app/

Theo dõi khủng hoảng của Man Dan FC: số trận thua liên tiếp, khoảng cách từ vị trí áp chót tới vùng an toàn, bảng xếp hạng và phản ứng của fan sau trận. Bên dưới là phong độ và lịch sử trận đấu, lọc theo giải. Toàn bộ dữ liệu là hư cấu.

## Kiến trúc

```
src/data/{matches,standings,reactions}.json ──Zod (schema.ts)──► loadData.ts
                                                  │
              lib/streaks.ts · lib/standings.ts (hàm thuần) ──► App.tsx
                ├─ CrisisHero         chuỗi thua hiện tại, mọi giải
                ├─ RelegationDelta    vị trí áp chót, khoảng cách điểm
                ├─ StandingsTable     aria-current + nhãn chữ cho Man Dan FC
                ├─ FanReactions       dải story + <dialog> gốc, ←/→/Esc
                └─ Phân tích theo giải: CompetitionFilter → StatCards · FormGuide · MatchTable

main.tsx: initSentry() (fail-safe) → createRoot(onUncaughtError/onRecoverableError = Sentry.reactErrorHandler)
          └─ Sentry.ErrorBoundary → ErrorFallback
```

| Lớp | Công nghệ | Ghi chú |
|---|---|---|
| UI | React 19 + Vite 8 + TypeScript strict | App tĩnh, không gọi API, không font/ảnh ngoài |
| Dữ liệu | JSON trong repo + Zod 4 | Kết quả W/D/L **tính từ tỉ số**; điểm, hiệu số, thứ hạng **tính từ bảng thô**; id phải duy nhất |
| Observability | Sentry React SDK v11 | Error + browser tracing (Web Vitals LCP/CLS/INP), `dataCollection` tắt PII, release = commit SHA |
| Hosting | Vercel (Root Directory `apps/mandan-tracker`) | Security headers + CSP trong `vercel.json`; Vercel KHÔNG tự deploy theo Git |

## Chạy ở máy

```powershell
npm ci
npm run dev          # http://localhost:5174
npm test             # Vitest: streak, standings, data contract, Sentry options
npm run test:e2e     # Playwright + axe trên bản build (vite preview :4174)
npm run lighthouse   # LHCI, assert >= 0.95 cho 4 hạng mục
npm run evidence     # tạo lại ảnh, axe.txt, sentry-web-vitals.txt trong docs/evidence/hw3-mandan-tracker
```

Sentry ở máy: `Copy-Item .env.example .env` rồi điền `VITE_SENTRY_DSN` (để trống = tắt).

## CI/CD — `.github/workflows/mandan-tracker.yml`

```
push / PR (apps/mandan-tracker/**)
  ├─ quality     typecheck · lint · Vitest · build
  ├─ e2e         Playwright + axe (WCAG 2.2 A/AA = 0 vi phạm)
  ├─ lighthouse  LHCI 3 lần, median >= 0.95 (Perf, A11y, Best Practices, SEO), CLS <= 0.1, LCP <= 2.5s
  └─ deploy      (chỉ khi 3 job trên xanh) vercel pull → vercel build → vercel deploy --prebuilt
                 main = production (lab06-two.vercel.app) · PR = preview
```

Trong `vercel build`, `@sentry/vite-plugin` upload source map dạng `hidden` lên Sentry (release = `GITHUB_SHA`) rồi **xoá `*.map` khỏi `dist`**.

| GitHub secret | Dùng cho |
|---|---|
| `VERCEL_TOKEN` (scope chỉ project `lab06`) · `VERCEL_ORG_ID` · `VERCEL_PROJECT_ID` | Vercel CLI |
| `SENTRY_AUTH_TOKEN` · `SENTRY_ORG` · `SENTRY_PROJECT` | Upload source map |

`VITE_SENTRY_DSN`, `VITE_SENTRY_TRACES_SAMPLE_RATE` nằm trong Environment Variables của Vercel với **Type = Config** (DSN là public theo thiết kế). Biến `VITE_*` bị nhúng vào JavaScript công khai → **không bao giờ** lưu dạng Secret và không bao giờ chứa bí mật thật.

## Runbook khi có sự cố

### 1. Trang trắng trên production
1. Mở DevTools → Console. Nếu thấy `[sentry] disabled because of invalid configuration` → biến `VITE_SENTRY_*` trên Vercel sai định dạng (ví dụ DSN dán kèm `"` hoặc `,`). App vẫn chạy nhờ `initSentry` fail-safe, chỉ Sentry bị tắt.
2. Vercel → Settings → Environment Variables → sửa giá trị (Type = Config) → Actions → **Run workflow** để build lại (biến `VITE_*` chỉ được nhúng lúc build).

### 2. Sentry báo issue mới trên production
1. Mở issue trên Sentry → xem **Release** (commit SHA) và stack trace (đã map về file `.tsx` nhờ source map).
2. Tái hiện ở máy: `git checkout <sha>` → `npm ci` → `npm run dev`.
3. Viết test tái hiện lỗi (Vitest nếu là logic, Playwright nếu là UI) → sửa → mở PR. CI xanh → merge → tự deploy.
4. Lỗi nghiêm trọng cần dừng ngay: **Rollback** (mục 4) trước, sửa sau.

### 3. Web Vitals xấu đi (Sentry → Insights → Web Vitals)
1. So sánh theo release để tìm commit làm tụt LCP/CLS/INP.
2. Chạy `npm run lighthouse` trên commit đó; xem bundle (`npm run build` in kích thước chunk).
3. Thủ phạm thường gặp: thêm thư viện nặng, ảnh không có kích thước, font ngoài. LHCI trong CI sẽ chặn PR nếu điểm < 95.

### 4. Rollback
- Vercel → project `lab06` → **Deployments** → chọn bản production trước đó → **⋯ → Promote to Production** (tức thì, không cần build lại).
- Hoặc `git revert <sha>` → push lên `main` → pipeline deploy lại bản cũ sau khi qua đủ cổng kiểm tra.

### 5. Pipeline đỏ
| Job | Cách xử lý |
|---|---|
| quality | Chạy lại đúng lệnh ở máy (`npm run typecheck` / `lint` / `test`) |
| e2e | Tải artifact `mandan-playwright-report` → `npx playwright show-report` |
| lighthouse | Mở link `storage.googleapis.com` trong log, xem audit nào kéo điểm xuống |
| deploy | `Not authorized` → token Vercel hết hạn / sai scope; lỗi Sentry upload → kiểm tra `SENTRY_AUTH_TOKEN` |

### 6. Xoay vòng secret (token lộ hoặc hết hạn — token Vercel hiện hết hạn 16/03/2027)
1. Thu hồi token cũ (Vercel → Account → Tokens; Sentry → Organization Tokens).
2. Tạo token mới cùng scope → cập nhật GitHub secret tương ứng → chạy lại workflow (**Run workflow**).