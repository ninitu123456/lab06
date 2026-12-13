import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';

const IGNORED_DIRS = new Set(['node_modules', 'dist', 'build', 'coverage', '.git', '.vite']);

/** Liệt kê đệ quy file trong `root`, bỏ qua thư mục build/dependency. */
export async function walkFiles(root: string, filter: (file: string) => boolean): Promise<string[]> {
  const info = await stat(root); // ném ENOENT/ENOTDIR nếu đường dẫn sai -> tool trả isError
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