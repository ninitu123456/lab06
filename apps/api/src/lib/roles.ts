import type { Database } from './prisma.js';

/** Danh mục vai trò của hệ thống: nguồn duy nhất cho seed và cho requireRole. */
export const ROLES = {
  moderator: 'Xác minh bằng chứng và ghi nhật ký kiểm duyệt',
} as const;
export type RoleName = keyof typeof ROLES;

/** Chạy lại bao nhiêu lần cũng được: role đã có thì chỉ cập nhật mô tả. */
export async function seedRoles(db: Database): Promise<void> {
  for (const [name, description] of Object.entries(ROLES)) {
    await db.role.upsert({ where: { name }, create: { name, description }, update: { description } });
  }
}
