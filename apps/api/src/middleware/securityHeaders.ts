import type { RequestHandler } from 'express';

const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

/** API chỉ trả JSON và text: không có gì cần tải thêm, nên CSP đóng hết thay vì mở từng nguồn. */
const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

const HEADERS = {
  'Content-Security-Policy': CONTENT_SECURITY_POLICY,
  // Trình duyệt bỏ qua header này trên HTTP, nên localhost không bị ép sang HTTPS.
  'Strict-Transport-Security': `max-age=${2 * ONE_YEAR_SECONDS}; includeSubDomains; preload`,
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY', // cho trình duyệt cũ chưa hiểu frame-ancestors
  'Referrer-Policy': 'no-referrer',
  // Trang khác không nhúng được response bằng <script> hay <img>. Không ảnh hưởng request CORS.
  'Cross-Origin-Resource-Policy': 'same-origin',
} as const;

/** Đứng đầu chuỗi middleware để response lỗi (400, 401, 403, 404, 500) cũng có đủ header. */
export const securityHeaders: RequestHandler = (_req, res, next) => {
  res.set(HEADERS);
  next();
};
