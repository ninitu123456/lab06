import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';

const IGNORED_DIRS = new Set(['node_modules', 'dist', 'build', 'coverage', '.git', '.vite', 'playwright-report', 'test-results']);

/** Liệt kê đệ quy file trong root (bỏ thư mục build/dependency). Đường dẫn sai -> ném lỗi -> tool trả isError. */
export async function walkFiles(root: string, filter: (file: string) => boolean): Promise<string[]> {
  const info = await stat(root);
  if (!info.isDirectory()) throw new Error(`Not a directory: ${root}`);

  const results: string[] = [];
  const visit = async (dir: string): Promise<void> => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name)) await visit(full);
      } else if (entry.isFile() && filter(full)) {
        results.push(full);
      }
    }
  };
  await visit(root);
  return results.sort();
}

/** Đường dẫn tương đối dạng "a/b.ts" (dấu / cả trên Windows) để báo cáo ổn định. */
export function relativePath(root: string, file: string): string {
  return path.relative(root, file).split(path.sep).join('/');
}

export function excerptOf(line: string): string {
  const trimmed = line.trim();
  return trimmed.length > 160 ? `${trimmed.slice(0, 157)}...` : trimmed;
}