# Homework 3: Man Dan FC Crisis & Table Tracker

Đề: Slide 21 (đặc tả) và Slide 32 (code contract). Code: [apps/mandan-tracker](../../apps/mandan-tracker). Bản chạy: https://lab06-two.vercel.app/

Kiểm chứng ngày 2026-12-16 trên Node 24: 58 test Vitest và 12 test E2E đều pass; typecheck, lint và build không lỗi; Lighthouse 100 ở cả 4 hạng mục trong 3 lần chạy ở máy.

## Yêu cầu → code → bằng chứng

Các file bằng chứng nằm trong [docs/evidence/hw3-mandan-tracker/](../evidence/hw3-mandan-tracker/).

| Yêu cầu (Slide 21, 32) | Code | Bằng chứng |
|---|---|---|
| Bộ đếm số trận thua liên tiếp | [CrisisHero.tsx](../../apps/mandan-tracker/src/components/CrisisHero.tsx), [streaks.ts](../../apps/mandan-tracker/src/lib/streaks.ts) | [01-desktop.png](../evidence/hw3-mandan-tracker/01-desktop.png) |
| Bảng xếp hạng, "2nd-from-bottom standings delta" | [StandingsTable.tsx](../../apps/mandan-tracker/src/components/StandingsTable.tsx), [RelegationDelta.tsx](../../apps/mandan-tracker/src/components/RelegationDelta.tsx), [standings.ts](../../apps/mandan-tracker/src/lib/standings.ts) | [01-desktop.png](../evidence/hw3-mandan-tracker/01-desktop.png), [03-mobile-360.png](../evidence/hw3-mandan-tracker/03-mobile-360.png) |
| Story phản ứng của fan sau trận | [FanReactions.tsx](../../apps/mandan-tracker/src/components/FanReactions.tsx) | [02-fan-story-dialog.png](../evidence/hw3-mandan-tracker/02-fan-story-dialog.png) |
| Vitest: streak-edge regression | [streaks.test.ts](../../apps/mandan-tracker/src/lib/streaks.test.ts), [standings.test.ts](../../apps/mandan-tracker/src/lib/standings.test.ts) | [vitest.txt](../evidence/hw3-mandan-tracker/vitest.txt) |
| Playwright: streak-edge assertions | [tracker.e2e.ts](../../apps/mandan-tracker/e2e/tracker.e2e.ts) | [e2e.txt](../evidence/hw3-mandan-tracker/e2e.txt) |
| WCAG 2.2 AA | Nhãn chữ đi kèm màu, `aria-current`, `<caption>`, `<dialog>` gốc | [axe.txt](../evidence/hw3-mandan-tracker/axe.txt): 0 vi phạm trên trang, trong dialog và ở 360px |
| Lighthouse ≥ 95 | [lighthouserc.json](../../apps/mandan-tracker/lighthouserc.json) | [lighthouse-summary.txt](../evidence/hw3-mandan-tracker/lighthouse-summary.txt), [lighthouse-median.html](../evidence/hw3-mandan-tracker/lighthouse-median.html) |
| Sentry: lỗi và Web Vitals | [sentry.ts](../../apps/mandan-tracker/src/lib/sentry.ts), [main.tsx](../../apps/mandan-tracker/src/main.tsx) | [sentry-web-vitals.txt](../evidence/hw3-mandan-tracker/sentry-web-vitals.txt): LCP, INP, CLS trong gói tin SDK gửi |
| CI/CD, deploy Vercel | [mandan-tracker.yml](../../.github/workflows/mandan-tracker.yml), [vercel.json](../../apps/mandan-tracker/vercel.json) | [04-github-actions.png](../evidence/hw3-mandan-tracker/04-github-actions.png), [06-live-desktop.png](../evidence/hw3-mandan-tracker/06-live-desktop.png), [GitHub Actions](https://github.com/ninitu123456/lab06/actions/workflows/mandan-tracker.yml) |

## Quyết định

- **Workflow tên `mandan-tracker.yml`, không phải `ci.yml`.** `ci.yml` của monorepo đã dùng làm cổng chung cho các package. Tracker có thêm Lighthouse và deploy, chỉ cần chạy khi `apps/mandan-tracker/**` thay đổi, và job `deploy` phải đợi `quality`, `e2e`, `lighthouse` của chính nó.
- **Chuỗi thua tính mọi giải** và không đổi theo bộ lọc. Phần "Phân tích theo giải" ở cuối trang mới dùng bộ lọc.
- **Điểm, hiệu số và thứ hạng được tính từ số trận và bàn thắng**, không nhập tay. Test kiểm tra dòng Man Dan FC trong bảng xếp hạng khớp với các trận giải vô địch trong `matches.json`.
- **3 đội cuối bảng xuống hạng.** Đề không ghi số đội, đây là giả định của bài.
- **`tracesSampleRate` mặc định 0.2** trong code. Nếu đặt `VITE_SENTRY_TRACES_SAMPLE_RATE` trên Vercel thì giá trị đó được dùng thay.

## Bundle

JavaScript 540.67 kB (gzip 171.62 kB), CSS 6.04 kB (gzip 1.83 kB). Vite cảnh báo chunk lớn hơn 500 kB; Lighthouse vẫn đo LCP 0.4 s và TBT 0 ms ở cấu hình desktop.

## Chạy lại

```powershell
cd apps\mandan-tracker; npm ci
npm run typecheck; npm run lint; npm test; npm run build
npx playwright install chromium
npm run test:e2e       # 12 test
npm run lighthouse
npm run evidence       # tạo lại ảnh, axe.txt, sentry-web-vitals.txt
```

Chạy ngoài thư mục OneDrive: Playwright bỏ qua file test đã được OneDrive đồng bộ mà không báo lỗi. Nếu số test ít hơn 12 thì đã gặp tình huống này.

## Giới hạn

- Giải đấu, đội bóng, tỉ số và fan đều là hư cấu, lưu tĩnh trong repo.
- Bằng chứng Web Vitals dùng DSN giả và chặn request ngay trong trình duyệt. Số liệu từ người dùng thật phải xem trên Sentry.
