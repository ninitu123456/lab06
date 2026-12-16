import { execFile } from 'node:child_process';
import path from 'node:path';

const UNVERIFIED = 'Not inside a git repository (or git is unavailable): ignore status could not be verified.';

/** File cấu hình môi trường thật; `.env.example` là file mẫu, được phép commit. */
export function isEnvFile(name: string): boolean {
  return name.startsWith('.env') && name !== '.env.example';
}

export type IgnoreStatus = { ignored: boolean; note?: string };

/**
 * `git check-ignore -q`: exit 0 = đã bị ignore, 1 = chưa (kể cả file đã lỡ được track), khác = không xác định được.
 * execFile không qua shell nên tên file lạ không thể chèn lệnh. KHÔNG mở file.
 */
export function gitIgnoreStatus(file: string, repoRoot: string): Promise<IgnoreStatus> {
  const relative = path.relative(repoRoot, file).split(path.sep).join('/');
  return new Promise((resolve) => {
    execFile('git', ['check-ignore', '-q', '--', relative], { cwd: repoRoot, windowsHide: true }, (error) => {
      if (!error) resolve({ ignored: true });
      else if (error.code === 1) resolve({ ignored: false });
      else resolve({ ignored: false, note: UNVERIFIED });
    });
  });
}
