import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { UserRepository } from '../repositories/userRepository.js';

const MAX_CACHED_USERS = 10_000;
const RETRY_AFTER_FAILURE_MS = 30_000;

/**
 * Sau khi token hợp lệ: bảo đảm user có trong PostgreSQL. Chỉ chạm database khi gặp user lần đầu
 * hoặc khi email/tên đổi, nên các request sau không tốn thêm truy vấn.
 *
 * PostgreSQL lỗi thì request vẫn đi tiếp: đăng bài không phụ thuộc phân quyền. Sau một lần lỗi thì tạm ngưng
 * đồng bộ một lúc, để mỗi request không phải chờ hết thời gian kết nối.
 */
export function createSyncUser(users: UserRepository, now: () => number = Date.now): RequestHandler {
  const synced = new Map<string, string>();
  let pausedUntil = 0;

  return async (req: Request, _res: Response, next: NextFunction) => {
    const user = req.user!;
    const profile = JSON.stringify([user.email, user.name]);
    if (synced.get(user.uid) !== profile && now() >= pausedUntil) {
      try {
        await users.upsertFromAuth(user);
        if (synced.size >= MAX_CACHED_USERS) synced.clear();
        synced.set(user.uid, profile);
      } catch (error) {
        pausedUntil = now() + RETRY_AFTER_FAILURE_MS;
        console.error('[api] cannot sync user to PostgreSQL:', error);
      }
    }
    next();
  };
}

/** Ghép guard + đồng bộ thành một handler: route không cần biết có bước đồng bộ hay không. */
export function withUserSync(authGuard: RequestHandler, syncUser: RequestHandler): RequestHandler {
  return (req, res, next) =>
    authGuard(req, res, (error?: unknown) => {
      if (error) next(error);
      else void syncUser(req, res, next);
    });
}
