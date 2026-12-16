import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';

export const MAX_EDIT_BYTES = 1024 * 1024;
const BLOCKED_SEGMENTS = new Set(['.git', 'node_modules']);

export class SandboxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SandboxError';
  }
}

/** Gốc repo mà tool được phép đụng tới. Mặc định = thư mục chạy server; đổi bằng A11Y_REPO_ROOT. */
export function repoRoot(): string {
  return path.resolve(process.env.A11Y_REPO_ROOT ?? process.cwd());
}

/** Đường dẫn tương đối so với root, luôn dùng dấu `/`. */
export function toRepoRelative(fullPath: string, root: string = repoRoot()): string {
  return path.relative(root, fullPath).split(path.sep).join('/');
}

/**
 * Resolve `input` (tương đối với root hoặc tuyệt đối) và bảo đảm:
 * - nằm TRONG root (chặn `../`, ổ đĩa khác, đường dẫn tuyệt đối bên ngoài)
 * - không đi qua `.git`, `node_modules`, không phải file `.env*`
 */
export function resolveInsideRoot(input: string, root: string = repoRoot()): string {
  const full = path.resolve(root, input);
  const relative = path.relative(root, full);

  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new SandboxError(`Path escapes the repo root: ${input}`);
  }
  const segments = relative.split(path.sep).filter(Boolean);
  if (segments.some((segment) => BLOCKED_SEGMENTS.has(segment))) {
    throw new SandboxError(`Path is inside a blocked folder (.git / node_modules): ${input}`);
  }
  if (segments.some((segment) => segment.startsWith('.env'))) {
    throw new SandboxError(`Refusing to touch env files: ${input}`);
  }
  return full;
}

/**
 * Bản dành cho file ĐÃ tồn tại: kiểm tra thêm realpath (symlink trỏ ra ngoài root bị chặn)
 * và kích thước tối đa.
 */
export async function resolveExistingFile(input: string, root: string = repoRoot()): Promise<string> {
  const full = resolveInsideRoot(input, root);
  const [realFile, realRoot] = await Promise.all([realpath(full), realpath(root)]);
  const relative = path.relative(realRoot, realFile);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new SandboxError(`Symlink escapes the repo root: ${input}`);
  }

  const info = await stat(realFile);
  if (!info.isFile()) throw new SandboxError(`Not a file: ${input}`);
  if (info.size > MAX_EDIT_BYTES) throw new SandboxError(`File larger than 1MB: ${input}`);
  return realFile;
}