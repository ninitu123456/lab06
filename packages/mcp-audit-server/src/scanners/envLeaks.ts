import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { walkFiles } from './walk.js';

const execFileAsync = promisify(execFile);

export type LeakKind =
  | 'private-key'
  | 'service-account'
  | 'aws-access-key'
  | 'hardcoded-secret'
  | 'heroku-url'
  | 'vite-secret-env'
  | 'env-not-gitignored';

export interface LeakFinding {
  file: string; // đường dẫn tương đối so với thư mục quét
  line: number; // 0 nếu là lỗi cấp file
  kind: LeakKind;
  excerpt: string; // đã che giá trị, không lặp lại secret
}

const SOURCE_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|json|ya?ml)$/i;
// File test cố tình chứa secret GIẢ (ghép chuỗi lúc chạy) để kiểm thử scanner -> bỏ qua.
const TEST_FILE = /\.(test|spec)\.[cm]?[jt]sx?$/i;
const ENV_FILE = /(^|[\\/])\.env(\.[\w-]+)?$/;

const LINE_RULES: { kind: LeakKind; pattern: RegExp }[] = [
  { kind: 'private-key', pattern: /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/ },
  { kind: 'service-account', pattern: /"type"\s*:\s*"service_account"/ },
  { kind: 'aws-access-key', pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  {
    kind: 'hardcoded-secret',
    pattern: /\b(?:api[_-]?secret|secret[_-]?key|client[_-]?secret|password)\b\s*[:=]\s*['"][^'"\s]{8,}['"]/i,
  },
  { kind: 'heroku-url', pattern: /https?:\/\/[\w.-]+\.herokuapp\.com/i },
  { kind: 'vite-secret-env', pattern: /\bVITE_[A-Z0-9_]*(?:SECRET|PRIVATE|PASSWORD)[A-Z0-9_]*\b/ },
];

/** Che phần giá trị để báo cáo không tự làm lộ secret. */
const mask = (line: string): string =>
  line.trim().replace(/(['"])[^'"]{4}([^'"]*)\1/g, (_m, q: string) => `${q}****${q}`).slice(0, 120);

async function isGitIgnored(file: string, cwd: string): Promise<boolean | null> {
  try {
    await execFileAsync('git', ['check-ignore', '-q', file], { cwd });
    return true; // exit 0 = bị ignore
  } catch (error) {
    const code = (error as { code?: number | string }).code;
    if (code === 1) return false; // exit 1 = KHÔNG bị ignore
    return null; // không phải git repo / không có git -> không kết luận được
  }
}

export async function scanEnvLeaks(dir: string): Promise<LeakFinding[]> {
  const root = path.resolve(dir);
  const findings: LeakFinding[] = [];

  // 1) File .env tồn tại nhưng không được .gitignore che.
  const envFiles = await walkFiles(root, (file) => ENV_FILE.test(file) && !file.endsWith('.env.example'));
  for (const file of envFiles) {
    if ((await isGitIgnored(file, root)) === false) {
      findings.push({ file: path.relative(root, file), line: 0, kind: 'env-not-gitignored', excerpt: '.env is not gitignored' });
    }
  }

  // 2) Pattern secret trong source/config.
  const sources = await walkFiles(root, (file) => SOURCE_EXT.test(file) && !TEST_FILE.test(file));
  for (const file of sources) {
    const lines = (await readFile(file, 'utf8')).split(/\r?\n/);
    lines.forEach((text, index) => {
      for (const rule of LINE_RULES) {
        if (rule.pattern.test(text)) {
          findings.push({ file: path.relative(root, file), line: index + 1, kind: rule.kind, excerpt: mask(text) });
        }
      }
    });
  }
  return findings;
}