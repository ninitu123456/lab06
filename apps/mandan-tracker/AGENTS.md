# AGENTS.md — apps/mandan-tracker (ưu tiên hơn AGENTS.md gốc trong thư mục này)

## Commands
- `npm run dev` (http://localhost:5174)
- `npm run typecheck` · `npm run lint` · `npm test` · `npm run build` · `npm run preview` (http://localhost:4174)
- `npm run test:e2e` — Playwright + axe trên bản build (`vite preview` :4174, Sentry tắt) · `npm run lighthouse` — LHCI ≥ 0.95

## Local rules
- Mount bằng `createRoot` (có guard `#root`); React 19, TypeScript strict.
- Dữ liệu trận đấu chỉ nằm trong `src/data/matches.json` và LUÔN đi qua Zod schema trước khi dùng.
- Logic tính chuỗi là hàm thuần trong `src/lib/` — sửa logic phải thêm Vitest.
- WCAG 2.2 AA: kết quả W/D/L luôn có chữ, không chỉ dựa vào màu; bảng có `<caption>` và `scope`.
- Lighthouse ≥ 95 cả 4 hạng mục: không thêm font/ảnh/script từ CDN ngoài.
- Chỉ biến `VITE_*` public (Sentry DSN). `SENTRY_AUTH_TOKEN`, `VERCEL_TOKEN` chỉ là GitHub secret, không bao giờ vào bundle.