import type { ChangedFile } from './github.js';

export const MAX_FILE_CHARS = 12_000;
export const MAX_TOTAL_CHARS = 60_000;

export interface DiffFile {
  path: string;
  status: string;
  additions: number;
  deletions: number;
  patch: string;
  truncated: boolean;
}

export type SkipReason = 'sensitive' | 'lockfile' | 'generated' | 'binary_or_too_large' | 'size_limit';

export interface PrDiff {
  files: DiffFile[];
  skipped: { path: string; reason: SkipReason }[];
}

const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

// Diff được gửi cho model bên ngoài: file có thể chứa secret thì chỉ báo tên, không gửi nội dung.
const SENSITIVE = /^\.env(?!\.example$)|\.(pem|key|p12|pfx)$|service-?account.*\.json$/i;
const LOCKFILE = /^(package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?)$/;
const GENERATED = /(^|\/)(dist|build|coverage|generated|node_modules)\/|\.(min\.(js|css)|map|snap)$/;

function skipReason(file: ChangedFile): SkipReason | undefined {
  if (SENSITIVE.test(nameOf(file.filename))) return 'sensitive';
  if (LOCKFILE.test(nameOf(file.filename))) return 'lockfile';
  if (GENERATED.test(file.filename)) return 'generated';
  if (file.patch === undefined) return 'binary_or_too_large';
  return undefined;
}

/** Code trước, tài liệu sau: nếu hết chỗ thì phần bị bỏ là phần ít quan trọng hơn. */
const priority = (file: ChangedFile) => (/\.(md|txt|csv)$/i.test(file.filename) ? 1 : 0);

/** Thêm số dòng của bản MỚI vào từng dòng patch, để model trích đúng dòng thay vì tự đếm. */
export function numberPatchLines(patch: string): string {
  let next = 0;
  return patch
    .split('\n')
    .map((line) => {
      const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(line);
      if (hunk) {
        next = Number(hunk[1]);
        return line;
      }
      if (line.startsWith('-') || line.startsWith('\\')) return `      ${line}`;
      const numbered = `${String(next).padStart(5)} ${line}`;
      next += 1;
      return numbered;
    })
    .join('\n');
}

/** Cắt ở cuối dòng để không có dòng code bị đứt giữa chừng. */
function cut(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const end = text.lastIndexOf('\n', limit);
  return end > 0 ? text.slice(0, end) : '';
}

export function buildPrDiff(changed: readonly ChangedFile[]): PrDiff {
  const files: DiffFile[] = [];
  const skipped: PrDiff['skipped'] = [];
  let remaining = MAX_TOTAL_CHARS;

  for (const file of [...changed].sort((a, b) => priority(a) - priority(b))) {
    const reason = skipReason(file);
    if (reason) {
      skipped.push({ path: file.filename, reason });
      continue;
    }
    const full = numberPatchLines(file.patch ?? '');
    const patch = cut(full, Math.min(MAX_FILE_CHARS, remaining));
    if (!patch && full) {
      skipped.push({ path: file.filename, reason: 'size_limit' });
      continue;
    }
    remaining -= patch.length;
    const { filename: path, status, additions, deletions } = file;
    files.push({ path, status, additions, deletions, patch, truncated: patch.length < full.length });
  }
  return { files, skipped };
}
