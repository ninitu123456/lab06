import type { Request } from 'express';

/**
 * Express 5 + @types/express: khi có middleware (authGuard) đứng trước handler, TypeScript không suy ra
 * params từ chuỗi route nữa -> req.params.x có kiểu string | string[] | undefined (wildcard *name trả mảng).
 * Chỉ nhận id dạng chuỗi; còn lại -> '' -> không khớp ObjectId -> route trả 404.
 */
export function idParam(req: Request): string {
  const value = req.params['id'];
  return typeof value === 'string' ? value : '';
}