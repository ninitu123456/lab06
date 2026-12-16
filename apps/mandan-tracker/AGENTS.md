# AGENTS.md — apps/mandan-tracker (ưu tiên hơn AGENTS.md gốc trong thư mục này)

## Commands
- `npm run dev` (http://localhost:5174)
- `npm run typecheck` · `npm run lint` · `npm test` · `npm run build` · `npm run preview` (http://localhost:4174)
- `npm run test:e2e` — Playwright + axe trên bản build (`vite preview` :4174, Sentry tắt) · `npm run lighthouse` — LHCI ≥ 0.95

## Local rules
- Mount bằng `createRoot` (có guard `#root`); React 19, TypeScript strict.
- Dữ liệu chỉ nằm trong `src/data/{matches,standings,reactions}.json` và LUÔN đi qua Zod schema (`loadData.ts`) trước khi dùng. Sửa trận giải vô địch thì phải sửa dòng Man Dan FC trong `standings.json` cho khớp (có test).
- Trọng tâm là chuỗi THUA và cuộc chiến trụ hạng; chuỗi thua ở đầu trang tính mọi giải, không theo bộ lọc.
- Logic tính chuỗi và bảng xếp hạng là hàm thuần trong `src/lib/` — sửa logic phải thêm Vitest.
- CSP `style-src 'self'`: không dùng inline style. Nút trong dialog dùng `aria-disabled`, không dùng `disabled`.
- WCAG 2.2 AA: kết quả W/D/L luôn có chữ, không chỉ dựa vào màu; bảng có `<caption>` và `scope`.
- Lighthouse ≥ 95 cả 4 hạng mục: không thêm font/ảnh/script từ CDN ngoài.
- Chỉ biến `VITE_*` public (Sentry DSN). `SENTRY_AUTH_TOKEN`, `VERCEL_TOKEN` chỉ là GitHub secret, không bao giờ vào bundle.
- CI/CD: `.github/workflows/mandan-tracker.yml` — quality, e2e, lighthouse phải xanh thì job deploy (Vercel) mới chạy. Vercel KHÔNG tự deploy theo Git (`vercel.json` → `git.deploymentEnabled: false`).
- Thêm domain gọi mạng mới phải cập nhật CSP `connect-src` trong `vercel.json`.