import type { Dirent } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import ts from 'typescript';
import { entryKind } from './entries.js';
import { gitIgnoreStatus, isEnvFile } from './envFiles.js';

export type SecretKind =
  | 'private-key'
  | 'cloud-api-key'
  | 'connection-string-credentials'
  | 'hardcoded-secret'
  | 'vite-secret-env'
  | 'process-env-in-client'
  | 'env-file-not-ignored';

export interface SecretFinding {
  /** Đường dẫn tương đối so với thư mục quét, dùng dấu `/`. */
  file: string;
  /** 1-based; 0 = cả file (env-file-not-ignored: file không được mở). */
  line: number;
  column: number;
  kind: SecretKind;
  /** Đã che giá trị secret (`abcd****`); với file .env chỉ là tên file. */
  excerpt: string;
  note?: string;
}

export interface ScanResult {
  filesScanned: number;
  /** Số file .env* đã kiểm tra trạng thái gitignore (không đọc nội dung). */
  envFilesChecked: number;
  findings: SecretFinding[];
}

const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs']);
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', 'test-results', 'playwright-report', '.vite']);
const MAX_FILE_BYTES = 1024 * 1024;

// Regex CHỈ áp lên nội dung string literal (AST đã loại comment, tên biến, JSX text...).
const LITERAL_PATTERNS: ReadonlyArray<{ kind: SecretKind; re: RegExp }> = [
  { kind: 'private-key', re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/ },
  {
    kind: 'cloud-api-key',
    re: /\b(?:AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|ghp_[0-9A-Za-z]{36}|sk_live_[0-9A-Za-z]{16,}|xox[abp]-[0-9A-Za-z-]{10,})\b/,
  },
  {
    kind: 'connection-string-credentials',
    re: /\b(?:mongodb(?:\+srv)?|postgres(?:ql)?|mysql|redis|amqp):\/\/[^:\s/@]+:[^@\s]+@/,
  },
];

/** Tên biến/thuộc tính KẾT THÚC bằng từ khoá secret (passwordLabel, secretCount... không khớp). */
const SECRET_NAME = /(?:secret|password|passwd|api_?key|private_?key|access_?token|auth_?token)$/i;
/** Biến VITE_* mang tên này sẽ bị Vite nhúng thẳng vào bundle client. */
const SECRET_ENV_NAME = /(?:SECRET|PRIVATE|PASSWORD|PASSWD|SERVICE_ACCOUNT|ACCESS_TOKEN)/;
const PLACEHOLDER = /^(?:x+|\*+|changeme|change-me|your[-_].*|<.*>|example.*|.*placeholder.*|1234567890\d*|todo|test|dummy|redacted)$/i;
/** Code chạy trên trình duyệt: src của app web, hoặc file JSX/TSX. */
const CLIENT_PATH = /(?:^|\/)(?:apps\/web\/src|client\/src|frontend\/src)\//;

export function isClientFile(relPath: string): boolean {
  return /\.(?:tsx|jsx)$/.test(relPath) || CLIENT_PATH.test(relPath);
}

export function mask(value: string): string {
  const trimmed = value.trim();
  return trimmed.length <= 4 ? '****' : `${trimmed.slice(0, 4)}****`;
}

function scriptKindFor(file: string): ts.ScriptKind {
  const ext = path.extname(file);
  if (ext === '.tsx') return ts.ScriptKind.TSX;
  if (ext === '.jsx') return ts.ScriptKind.JSX;
  if (ext === '.js' || ext === '.mjs' || ext === '.cjs') return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
}

function nameOf(node: ts.PropertyName | ts.BindingName): string | undefined {
  if (ts.isIdentifier(node) || ts.isStringLiteral(node) || ts.isPrivateIdentifier(node)) return node.text;
  return undefined;
}

function isStringLike(node: ts.Node): node is ts.StringLiteral | ts.NoSubstitutionTemplateLiteral {
  return ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node);
}

/** `import.meta.env` */
function isImportMetaEnv(node: ts.Expression): boolean {
  return (
    ts.isPropertyAccessExpression(node) &&
    node.name.text === 'env' &&
    ts.isMetaProperty(node.expression) &&
    node.expression.keywordToken === ts.SyntaxKind.ImportKeyword &&
    node.expression.name.text === 'meta'
  );
}

/** `process.env` */
function isProcessEnv(node: ts.Expression): boolean {
  return (
    ts.isPropertyAccessExpression(node) &&
    node.name.text === 'env' &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === 'process'
  );
}

/** Tên biến env trong `x.env.NAME` hoặc `x.env['NAME']`. */
function envKey(node: ts.Node): { target: ts.Expression; key: string } | undefined {
  if (ts.isPropertyAccessExpression(node)) return { target: node.expression, key: node.name.text };
  if (ts.isElementAccessExpression(node) && isStringLike(node.argumentExpression)) {
    return { target: node.expression, key: node.argumentExpression.text };
  }
  return undefined;
}

/** Quét 1 file nguồn (hàm thuần, test được không cần đĩa). */
export function scanSource(relPath: string, text: string): SecretFinding[] {
  const sourceFile = ts.createSourceFile(relPath, text, ts.ScriptTarget.Latest, true, scriptKindFor(relPath));
  const client = isClientFile(relPath);
  const findings: SecretFinding[] = [];

  const add = (node: ts.Node, kind: SecretKind, excerpt: string) => {
    const { line, character } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
    findings.push({ file: relPath, line: line + 1, column: character + 1, kind, excerpt });
  };

  const visit = (node: ts.Node): void => {
    // 1) Mẫu secret có định dạng rõ ràng bên trong string literal.
    if (isStringLike(node)) {
      for (const { kind, re } of LITERAL_PATTERNS) {
        const match = re.exec(node.text);
        if (match) {
          add(node, kind, mask(match[0]));
          break;
        }
      }
    }

    // 2) Gán chuỗi thật cho biến/thuộc tính mang tên secret.
    if ((ts.isVariableDeclaration(node) || ts.isPropertyAssignment(node)) && node.initializer) {
      const name = nameOf(node.name);
      const init = node.initializer;
      if (name && SECRET_NAME.test(name) && isStringLike(init)) {
        const value = init.text;
        const looksReal = value.length >= 8 && !/\s/.test(value) && !PLACEHOLDER.test(value);
        const alreadyReported = LITERAL_PATTERNS.some(({ re }) => re.test(value));
        if (looksReal && !alreadyReported) add(init, 'hardcoded-secret', `${name} = ${mask(value)}`);
      }
    }

    // 3) Biến môi trường bị lộ ra client.
    const access = envKey(node);
    if (access) {
      if (isImportMetaEnv(access.target) && access.key.startsWith('VITE_') && SECRET_ENV_NAME.test(access.key)) {
        add(node, 'vite-secret-env', `import.meta.env.${access.key}`);
      }
      if (client && isProcessEnv(access.target)) {
        add(node, 'process-env-in-client', `process.env.${access.key}`);
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
  return findings;
}

async function* walk(dir: string): AsyncGenerator<string> {
  let entries: Dirent[];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const kind = await entryKind(entry, full);
    if (kind === 'directory') {
      if (!SKIP_DIRS.has(entry.name)) yield* walk(full);
    } else if (kind === 'file') {
      yield full;
    }
  }
}

/**
 * Quét cả thư mục. Ném lỗi nếu `dir` không tồn tại / không phải thư mục.
 * `repoRoot`: nơi chạy `git check-ignore` cho các file .env* tìm thấy.
 */
export async function scanDirectory(dir: string, repoRoot: string = dir): Promise<ScanResult> {
  const root = path.resolve(dir);
  const info = await stat(root);
  if (!info.isDirectory()) throw new Error(`Not a directory: ${dir}`);

  const findings: SecretFinding[] = [];
  let filesScanned = 0;
  let envFilesChecked = 0;
  for await (const file of walk(root)) {
    const name = path.basename(file);
    const relPath = path.relative(root, file).split(path.sep).join('/');

    // KHÔNG BAO GIỜ mở file .env*: chỉ hỏi git xem nó đã bị ignore chưa.
    if (name.startsWith('.env')) {
      if (!isEnvFile(name)) continue;
      envFilesChecked += 1;
      const { ignored, note } = await gitIgnoreStatus(file, path.resolve(repoRoot));
      if (!ignored) {
        findings.push({ file: relPath, line: 0, column: 0, kind: 'env-file-not-ignored', excerpt: name, ...(note ? { note } : {}) });
      }
      continue;
    }

    if (!SOURCE_EXTENSIONS.has(path.extname(name))) continue;
    const { size } = await stat(file);
    if (size > MAX_FILE_BYTES) continue;
    findings.push(...scanSource(relPath, await readFile(file, 'utf8')));
    filesScanned += 1;
  }
  return { filesScanned, envFilesChecked, findings };
}