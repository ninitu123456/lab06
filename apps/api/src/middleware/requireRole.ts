import type { RequestHandler } from 'express';
import type { RoleName } from '../lib/roles.js';
import type { UserRepository } from '../repositories/userRepository.js';
import { HttpError } from './errorHandler.js';

/**
 * Đặt SAU authGuard. Vai trò đọc từ PostgreSQL ở mỗi request nên thu hồi quyền có hiệu lực ngay.
 * Không hỏi được PostgreSQL thì từ chối (503): phân quyền không bao giờ được mặc định cho qua.
 */
export function createRequireRole(users: UserRepository | undefined, role: RoleName): RequestHandler {
  return async (req, _res, next) => {
    if (!users) throw new HttpError(503, 'Role checks are not configured');
    let allowed: boolean;
    try {
      allowed = await users.hasRole(req.user!.uid, role);
    } catch (error) {
      console.error('[api] cannot read roles from PostgreSQL:', error);
      throw new HttpError(503, 'Role checks are temporarily unavailable');
    }
    if (!allowed) throw new HttpError(403, `Requires the ${role} role`);
    next();
  };
}
