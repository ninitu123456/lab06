import type { Dirent } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';

export type EntryKind = 'file' | 'directory' | undefined;

/**
 * Phân loại 1 mục khi duyệt thư mục; symlink thật -> undefined (không đi theo).
 * OneDrive đổi file đã đồng bộ thành reparse point, Node báo chúng là symlink dù chúng trỏ về CHÍNH MÌNH.
 * Bỏ qua chúng thì scanner báo "clean" trong khi chưa đọc file, nên phải phân biệt hai trường hợp.
 */
export async function entryKind(entry: Dirent, full: string): Promise<EntryKind> {
  if (entry.isFile()) return 'file';
  if (entry.isDirectory()) return 'directory';
  if (!entry.isSymbolicLink()) return undefined;
  try {
    // So với realpath của thư mục cha: bản thân đường dẫn quét có thể đi qua một link hợp lệ (vd /tmp trên macOS).
    const self = path.join(await realpath(path.dirname(full)), entry.name);
    if ((await realpath(full)) !== self) return undefined;
    const info = await stat(full);
    return info.isFile() ? 'file' : info.isDirectory() ? 'directory' : undefined;
  } catch {
    return undefined; // link hỏng
  }
}
