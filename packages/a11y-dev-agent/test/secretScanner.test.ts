import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isClientFile, mask, scanDirectory, scanSource } from '../src/lib/secretScanner.js';

// Secret GIẢ được ghép lúc chạy -> không có chuỗi secret nguyên vẹn nào nằm trong repo.
const FAKE_SECRET = ['not', 'a', 'real', 'secret', '42'].join('-');
const FAKE_PEM = ['-----BEGIN', 'PRIVATE', 'KEY-----'].join(' ');
const FAKE_AWS = ['AKIA', 'ABCDEFGHIJKLMNOP'].join('');
const FAKE_MONGO = ['mongodb+srv://', 'admin', ':', 'pa55word', '@cluster0.example.net/app'].join('');

describe('scanSource — AST based', () => {
  it('flags a hardcoded secret assigned to a secret-named variable and masks it', () => {
    const findings = scanSource('src/config.ts', `export const apiSecret = '${FAKE_SECRET}';\n`);
    expect(findings).toEqual([
      expect.objectContaining({ kind: 'hardcoded-secret', line: 1, excerpt: 'apiSecret = not-****' }),
    ]);
    expect(JSON.stringify(findings)).not.toContain(FAKE_SECRET);
  });

  it('flags secret-named object properties too', () => {
    const findings = scanSource('src/config.ts', `export const cfg = { client_secret: '${FAKE_SECRET}' };\n`);
    expect(findings.map((f) => f.kind)).toEqual(['hardcoded-secret']);
  });

  it('ignores secrets that only appear inside comments (regex-only scanners fail here)', () => {
    const code = `// const apiSecret = '${FAKE_SECRET}';\n/* password = '${FAKE_SECRET}' */\nexport const a = 1;\n`;
    expect(scanSource('src/a.ts', code)).toEqual([]);
  });

  it('ignores placeholders, human text and names that merely contain "password"', () => {
    const code = [
      "const password = 'changeme';",
      "const apiKey = '';",
      "const env = { VITE_FIREBASE_API_KEY: 'e2e-placeholder' };",
      "const labels = { passwordLabel: 'Mật khẩu của bạn', password: 'Nhập mật khẩu' };",
    ].join('\n');
    expect(scanSource('src/form.ts', code)).toEqual([]);
  });

  it('detects private keys, cloud API keys and credentialed connection strings in string literals', () => {
    const code = [
      `const pem = '${FAKE_PEM}';`,
      `const region = { id: '${FAKE_AWS}' };`,
      `const uri = '${FAKE_MONGO}';`,
    ].join('\n');
    const kinds = scanSource('src/server.ts', code).map((f) => f.kind);
    expect(kinds).toEqual(['private-key', 'cloud-api-key', 'connection-string-credentials']);
  });

  it('flags secret-looking VITE_* vars but not public ones', () => {
    const code = [
      'const a = import.meta.env.VITE_STRIPE_SECRET_KEY;',
      "const b = import.meta.env['VITE_DB_PASSWORD'];",
      'const c = import.meta.env.VITE_PUSHER_KEY;',
      'const d = import.meta.env.MODE;',
    ].join('\n');
    const findings = scanSource('apps/web/src/lib/env.ts', code);
    expect(findings.map((f) => f.excerpt)).toEqual([
      'import.meta.env.VITE_STRIPE_SECRET_KEY',
      'import.meta.env.VITE_DB_PASSWORD',
    ]);
  });

  it('flags process.env in browser code only', () => {
    const code = 'export const key = process.env.PUSHER_SECRET;\n';
    expect(scanSource('apps/web/src/lib/pusher.ts', code).map((f) => f.kind)).toEqual(['process-env-in-client']);
    expect(scanSource('src/components/Card.tsx', code).map((f) => f.kind)).toEqual(['process-env-in-client']);
    expect(scanSource('apps/api/src/lib/pusher.ts', code)).toEqual([]);
    expect(scanSource('apps/web/playwright.config.ts', code)).toEqual([]);
  });

  it('reports 1-based line and column of the offending node', () => {
    const findings = scanSource('src/a.ts', `\n\n  const token = { auth_token: '${FAKE_SECRET}' };\n`);
    expect(findings[0]).toMatchObject({ line: 3 });
    expect(findings[0]!.column).toBeGreaterThan(1);
  });
});

describe('helpers', () => {
  it('mask keeps at most 4 leading characters', () => {
    expect(mask('abcdefgh')).toBe('abcd****');
    expect(mask('abc')).toBe('****');
  });

  it('isClientFile recognises browser code', () => {
    expect(isClientFile('apps/web/src/App.tsx')).toBe(true);
    expect(isClientFile('apps/web/src/lib/env.ts')).toBe(true);
    expect(isClientFile('apps/api/src/server.ts')).toBe(false);
  });
});

describe('scanDirectory', () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'a11y-secrets-'));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('returns clean for a project without secrets', async () => {
    await writeFile(path.join(dir, 'index.ts'), "export const url = '/api/v2/posts';\n");
    expect(await scanDirectory(dir)).toEqual({ filesScanned: 1, envFilesChecked: 0, findings: [] });
  });

  it('never reads .env files and skips node_modules', async () => {
    await writeFile(path.join(dir, '.env'), `API_SECRET=${FAKE_SECRET}\n`);
    await writeFile(path.join(dir, '.env.local.ts'), `export const apiSecret = '${FAKE_SECRET}';\n`);
    await mkdir(path.join(dir, 'node_modules', 'pkg'), { recursive: true });
    await writeFile(path.join(dir, 'node_modules', 'pkg', 'index.js'), `const apiSecret = '${FAKE_SECRET}';\n`);
    await writeFile(path.join(dir, 'app.ts'), 'export const ok = true;\n');

    const result = await scanDirectory(dir);
    expect(result).toMatchObject({ filesScanned: 1, envFilesChecked: 2 });
    expect(result.findings.map((f) => f.kind)).toEqual(['env-file-not-ignored', 'env-file-not-ignored']);
    expect(JSON.stringify(result)).not.toContain(FAKE_SECRET);
  });

  it('uses forward-slash relative paths in findings', async () => {
    await mkdir(path.join(dir, 'src', 'lib'), { recursive: true });
    await writeFile(path.join(dir, 'src', 'lib', 'cfg.ts'), `export const apiKey = '${FAKE_SECRET}';\n`);
    const { findings } = await scanDirectory(dir);
    expect(findings[0]?.file).toBe('src/lib/cfg.ts');
  });

  it('throws for a missing directory', async () => {
    await expect(scanDirectory(path.join(dir, 'nope'))).rejects.toThrow();
  });
});