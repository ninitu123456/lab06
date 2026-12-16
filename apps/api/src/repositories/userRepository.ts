import { randomUUID } from 'node:crypto';
import type { Database } from '../lib/prisma.js';
import type { RoleName } from '../lib/roles.js';
import type { AuthUser } from '../middleware/auth.js';

export interface UserRecord {
  id: string;
  firebaseUid: string;
  email: string | null;
  displayName: string | null;
}

export interface UserRepository {
  /** Tạo hoặc cập nhật bản ghi theo Firebase uid. Gọi song song cho cùng uid vẫn chỉ có 1 dòng. */
  upsertFromAuth(user: AuthUser): Promise<UserRecord>;
  hasRole(firebaseUid: string, role: RoleName): Promise<boolean>;
  /** Trả về false nếu chưa có user này (chưa đăng nhập lần nào). Gán lại vai trò đã có là vô hại. */
  grantRole(firebaseUid: string, role: RoleName): Promise<boolean>;
}

const MAX_DISPLAY_NAME = 200;
const select = { id: true, firebaseUid: true, email: true, displayName: true } as const;

/** Token không có email/tên thì giữ giá trị cũ, không ghi đè bằng null. */
const profileOf = ({ email, name }: AuthUser) => ({
  ...(email ? { email } : {}),
  ...(name ? { displayName: name.slice(0, MAX_DISPLAY_NAME) } : {}),
});

export function createPrismaUserRepository(db: Database): UserRepository {
  return {
    upsertFromAuth(user) {
      const profile = profileOf(user);
      return db.user.upsert({
        where: { firebaseUid: user.uid },
        create: { firebaseUid: user.uid, ...profile },
        update: profile,
        select,
      });
    },
    async hasRole(firebaseUid, role) {
      const row = await db.userRole.findFirst({
        where: { user: { firebaseUid }, role: { name: role } },
        select: { roleId: true },
      });
      return row !== null;
    },
    async grantRole(firebaseUid, roleName) {
      const [user, role] = await Promise.all([
        db.user.findUnique({ where: { firebaseUid }, select: { id: true } }),
        db.role.findUniqueOrThrow({ where: { name: roleName }, select: { id: true } }),
      ]);
      if (!user) return false;
      const key = { userId: user.id, roleId: role.id };
      await db.userRole.upsert({ where: { userId_roleId: key }, create: key, update: {} });
      return true;
    },
  };
}

/** Bản in-memory cho unit test: chạy không cần PostgreSQL. */
export function createInMemoryUserRepository(): UserRepository {
  const users = new Map<string, UserRecord>();
  const roles = new Map<string, Set<RoleName>>();
  return {
    async upsertFromAuth(user) {
      const current = users.get(user.uid) ?? { id: randomUUID(), firebaseUid: user.uid, email: null, displayName: null };
      const next = { ...current, ...profileOf(user) };
      users.set(user.uid, next);
      return next;
    },
    async hasRole(firebaseUid, role) {
      return roles.get(firebaseUid)?.has(role) ?? false;
    },
    async grantRole(firebaseUid, role) {
      if (!users.has(firebaseUid)) return false;
      roles.set(firebaseUid, (roles.get(firebaseUid) ?? new Set()).add(role));
      return true;
    },
  };
}
