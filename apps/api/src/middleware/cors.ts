import type { RequestHandler } from 'express';

const ALLOWED_METHODS = 'GET, POST';
const ALLOWED_HEADERS = 'Authorization, Content-Type';
/** Web cần đọc: chờ bao lâu khi bị giới hạn, và biết response là bản trả lại của bài đã tạo. */
const EXPOSED_HEADERS = 'Retry-After, Idempotent-Replayed';
const PREFLIGHT_CACHE_SECONDS = 600;

/**
 * Chỉ origin trong danh sách mới gọi được API từ trình duyệt.
 * Origin lạ bị từ chối hẳn (403), không chỉ thiếu header: nếu chỉ thiếu header thì trình duyệt giấu response
 * nhưng server vẫn đã chạy xong request.
 * Request không có `Origin` (curl, health check, GET cùng origin) đi tiếp và vẫn phải qua authGuard như thường.
 * Không bật credentials: API dùng Bearer token, không dùng cookie.
 */
export function createCors(allowedOrigins: readonly string[]): RequestHandler {
  const allowlist = new Set(allowedOrigins);
  return (req, res, next) => {
    res.vary('Origin'); // cache trung gian không được trả response của origin này cho origin khác
    const origin = req.get('origin');
    if (origin === undefined) {
      next();
      return;
    }
    if (!allowlist.has(origin)) {
      res.status(403).json({ error: 'Origin is not allowed' });
      return;
    }
    res.set({ 'Access-Control-Allow-Origin': origin, 'Access-Control-Expose-Headers': EXPOSED_HEADERS });

    if (req.method === 'OPTIONS' && req.get('access-control-request-method')) {
      res.vary('Access-Control-Request-Method, Access-Control-Request-Headers');
      res.set({
        'Access-Control-Allow-Methods': ALLOWED_METHODS,
        'Access-Control-Allow-Headers': ALLOWED_HEADERS,
        'Access-Control-Max-Age': String(PREFLIGHT_CACHE_SECONDS),
      });
      res.status(204).end();
      return;
    }
    next();
  };
}
