/**
 * Tái tạo ảnh PNG bằng chứng cho docs/evidence/ — chạy: `npm run evidence` (trong apps/web).
 *
 * Nguyên tắc: mọi ảnh là output/UI THẬT ở thời điểm chạy.
 *  - Ảnh terminal: chạy lệnh thật bằng spawnSync, đưa stdout+stderr vào trang HTML kiểu terminal rồi chụp.
 *  - Ảnh UI: app chạy với env giả, mạng bị cô lập bằng fixture `auto` của e2e/fixtures.ts (mock API, chặn CDN/Pusher).
 *  - Ảnh GitHub: repo public -> chụp trang Actions/PR không đăng nhập.
 * Trước khi render, mọi đoạn text đi qua assertNoSecrets(); khớp mẫu secret -> dừng, không tạo ảnh.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { expect, POSTS, test } from '../e2e/fixtures';

const REPO = path.resolve(process.cwd(), '../..');
const OUT = path.join(REPO, 'docs', 'evidence');
const GH = 'https://github.com/ninitu123456/lab06';
const GREEN_MAIN_RUN = `${GH}/actions/runs/49070872178`;
const DEMO_PR_RUN = `${GH}/actions/runs/49069689530`;
const DEMO_PR = `${GH}/pull/1`;

const SECRET_PATTERNS = [/AIza[0-9A-Za-z_-]{20,}/, /PRIVATE KEY/, /api_secret/, /_SECRET=/];

function assertNoSecrets(text: string, where: string): void {
  for (const pattern of SECRET_PATTERNS) {
    if (pattern.test(text)) throw new Error(`Refused to render ${where}: text matches secret pattern ${pattern}`);
  }
}

interface CmdResult {
  display: string;
  cwd: string;
  output: string;
  exit: number;
  at: string;
  /** Ghi đè dòng cuối: null = không in exit code (khối trích log / tổng hợp không có exit code thật). */
  exitLabel?: string | null;
}

const results = new Map<string, CmdResult>();

/** Env cho tiến trình con: bỏ biến màu và biến nội bộ của Playwright (để vitest/playwright lồng chạy sạch). */
function childEnv(): NodeJS.ProcessEnv {
  // Không đặt NO_COLOR: Playwright lồng bên trong tự đặt FORCE_COLOR cho worker -> Node cảnh báo xung đột.
  // Output không phải TTY nên hầu như không có màu; phần còn lại do stripAnsi() gỡ.
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.FORCE_COLOR;
  delete env.NO_COLOR;
  for (const key of Object.keys(env)) {
    if (/^(PW_|PLAYWRIGHT_|TEST_)/.test(key) || key === 'NODE_OPTIONS') delete env[key];
  }
  return env;
}

// eslint-disable-next-line no-control-regex
const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');

/**
 * Chạy lệnh thật. `shell: true` cho npm/npx (.cmd trên Windows); git/curl gọi trực tiếp để regex không bị shell parse.
 */
function run(key: string, display: string, cwdRel: string, file: string, args: string[], shell = false): CmdResult {
  const cwd = path.join(REPO, cwdRel);
  const proc = spawnSync(shell ? `${file} ${args.join(' ')}` : file, shell ? [] : args, {
    cwd,
    env: childEnv(),
    shell,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  const output = stripAnsi(`${proc.stdout ?? ''}${proc.stderr ?? ''}`).replace(/\r\n/g, '\n').trimEnd();
  const result = { display, cwd: cwdRel, output, exit: proc.status ?? -1, at: new Date().toLocaleString('vi-VN') };
  results.set(key, result);
  return result;
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function shootTerminal(page: Page, title: string, blocks: CmdResult[], file: string): Promise<void> {
  const body = blocks
    .map(
      (b) =>
        `<div class="meta">lab06${b.cwd ? '/' + escapeHtml(b.cwd) : ''} · ${escapeHtml(b.at)}</div>` +
        `<div class="cmd">$ ${escapeHtml(b.display)}</div>` +
        `<pre>${escapeHtml(b.output || '(không có output)')}</pre>` +
        (b.exitLabel === null ? '' : b.exitLabel ? `<div class="exit nz">${escapeHtml(b.exitLabel)}</div>` : `<div class="exit ${b.exit === 0 ? 'ok' : 'nz'}">exit code: ${b.exit}</div>`),
    )
    .join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{margin:0;background:#0d1117;color:#c9d1d9;font:14px/1.45 Consolas,"Cascadia Mono","DejaVu Sans Mono",monospace;min-height:800px}
    .bar{background:#161b22;padding:10px 16px;color:#8b949e;border-bottom:1px solid #30363d}
    .bar b{color:#e6edf3} .wrap{padding:12px 18px}
    .meta{color:#8b949e;margin-top:10px} .cmd{color:#7ee787;font-weight:bold}
    pre{margin:4px 0;white-space:pre-wrap;word-break:break-word} .exit{margin-bottom:8px} .ok{color:#7ee787} .nz{color:#ffa657}
  </style></head><body><div class="bar"><b>${escapeHtml(title)}</b></div><div class="wrap">${body}</div></body></html>`;
  assertNoSecrets(html, file);
  await page.setContent(html);
  await page.screenshot({ path: target(file), fullPage: true });
}

function target(file: string): string {
  const full = path.join(OUT, file);
  mkdirSync(path.dirname(full), { recursive: true });
  return full;
}

const npm = (key: string, cwd: string, args: string[]) => run(key, `npm ${args.join(' ')}`, cwd, 'npm', args, true);
const npx = (key: string, cwd: string, args: string[]) => run(key, `npx ${args.join(' ')}`, cwd, 'npx', args, true);

test.describe.configure({ mode: 'serial' });

test.describe('0.1 React 19 + auth', () => {
  test('01 quality gates web', async ({ page }) => {
    const blocks = [
      npm('web-typecheck', 'apps/web', ['run', 'typecheck']),
      npm('web-lint', 'apps/web', ['run', 'lint']),
      npm('web-test', 'apps/web', ['test']),
      npm('web-build', 'apps/web', ['run', 'build']),
    ];
    for (const b of blocks) expect(b.exit, b.display).toBe(0);
    await shootTerminal(page, 'apps/web — typecheck · lint · test · build', blocks, '0.1-react19-auth/01-quality-gates-web.png');
  });

  test('02 + 03 auth dialog labels and Zod errors', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Đăng ký' }).click();
    const dialog = page.getByRole('dialog', { name: 'Đăng ký' });
    await expect(dialog.getByLabel('Username')).toBeVisible();
    await expect(dialog.getByLabel('Email')).toBeVisible();
    await expect(dialog.getByLabel('Mật khẩu')).toBeVisible();
    await page.screenshot({ path: target('0.1-react19-auth/02-auth-dialog-labels.png') });

    await dialog.getByRole('button', { name: 'Đăng ký' }).click();
    await expect(dialog.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true');
    await expect(dialog.getByText('Email không hợp lệ')).toBeVisible();
    await page.screenshot({ path: target('0.1-react19-auth/03-auth-dialog-zod-errors.png') });
  });

  test('04 no legacy patterns', async ({ page }) => {
    const usage = run(
      'legacy-usage',
      `git grep -nE "ReactDOM\\.render\\(|from ['\\"]firebase/compat" -- apps/web/src`,
      '',
      'git',
      ['grep', '-nE', `ReactDOM\\.render\\(|from ['"]firebase/compat`, '--', 'apps/web/src'],
    );
    const center = run('legacy-center', 'git grep -n "<center" -- apps/web/src', '', 'git', ['grep', '-n', '<center', '--', 'apps/web/src']);
    expect(usage.exit).toBe(1); // git grep: exit 1 = không có kết quả
    await shootTerminal(page, 'apps/web/src — không còn pattern legacy (exit 1 = không khớp)', [usage, center], '0.1-react19-auth/04-no-legacy-patterns.png');
  });
});

test.describe('0.2 feed delta sync', () => {
  test('01 feed cards + 02 aria-pressed toggle', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('article')).toHaveCount(POSTS.length);
    await page.screenshot({ path: target('0.2-feed-delta-sync/01-feed-cards.png') });

    const like = page.getByRole('button', { name: `Thích bài của ${POSTS[0]!.username}` });
    await like.focus();
    await page.keyboard.press('Space');
    const unlike = page.getByRole('button', { name: `Bỏ thích bài của ${POSTS[0]!.username}` });
    await expect(unlike).toHaveAttribute('aria-pressed', 'true');
    await expect(unlike).toBeFocused();
    await page.screenshot({ path: target('0.2-feed-delta-sync/02-aria-pressed-toggle.png') });
  });

  test('03 vitest mergePost', async ({ page }) => {
    const b = npx('feed-test', 'apps/web', ['vitest', 'run', 'src/lib/feed.test.ts', '--reporter=verbose']);
    expect(b.exit).toBe(0);
    await shootTerminal(page, 'apps/web — Vitest mergePost / mergePosts (dedupe _id)', [b], '0.2-feed-delta-sync/03-vitest-mergePost.png');
  });
});

test.describe('1.1 direct upload', () => {
  test('01 architecture diagram (mermaid)', async ({ page }) => {
    const adr = readFileSync(path.join(REPO, 'docs', 'exercise-1.1-storage-architecture.md'), 'utf8');
    const diagram = /```mermaid\r?\n([\s\S]*?)```/.exec(adr)?.[1];
    expect(diagram, 'mermaid block in ADR').toBeTruthy();
    await page.setContent(
      `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;padding:16px;font-family:sans-serif;background:#fff}
      h1{font-size:16px;margin:0 0 8px} .mermaid svg{max-height:730px;width:auto!important;display:block;margin:auto}</style></head>
      <body><h1>docs/exercise-1.1-storage-architecture.md §2 — Direct Upload 3 bước (render từ khối mermaid)</h1>
      <pre class="mermaid">${escapeHtml(diagram!)}</pre></body></html>`,
    );
    await page.addScriptTag({ url: 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js' });
    await page.evaluate(async () => {
      const m = (window as unknown as { mermaid: { initialize: (c: object) => void; run: () => Promise<void> } }).mermaid;
      m.initialize({ startOnLoad: false, theme: 'default' });
      await m.run();
    });
    await expect(page.locator('.mermaid svg')).toBeVisible();
    await page.screenshot({ path: target('1.1-direct-upload/01-architecture-diagram.png') });
  });

  test('02 vitest mediaUpload', async ({ page }) => {
    const b = npx('media-test', 'apps/web', ['vitest', 'run', 'src/lib/mediaUpload.test.ts', '--reporter=verbose']);
    expect(b.exit).toBe(0);
    await shootTerminal(page, 'apps/web — Vitest mediaUpload (401, schema, MIME, không lộ secret)', [b], '1.1-direct-upload/02-vitest-mediaUpload.png');
  });
});

test.describe('1.2 express signing api', () => {
  test('01 vitest supertest + 02 versions', async ({ page }) => {
    const t = npx('api-test', 'apps/api', ['vitest', 'run', '--reporter=verbose']);
    expect(t.exit).toBe(0);
    await shootTerminal(page, 'apps/api — Vitest + Supertest', [t], '1.2-express-signing-api/01-vitest-supertest.png');
    const v = npm('api-versions', 'apps/api', ['ls', 'express', 'mongoose', 'multer', '--depth=0']);
    expect(v.exit).toBe(0);
    await shootTerminal(page, 'apps/api — phiên bản Express / Mongoose / Multer', [v], '1.2-express-signing-api/02-versions.png');
  });
  // 03-health-and-401.png: chỉ chụp khi API đang chạy sẵn (không tự bật vì cần MongoDB + .env thật) -> xem docs/evidence/README.md.
});

test.describe('2.1 mcp server', () => {
  test('01 vitest mcp', async ({ page }) => {
    const b = npx('mcp-test', 'packages/mcp-audit-server', ['vitest', 'run', '--reporter=verbose']);
    expect(b.exit).toBe(0);
    await shootTerminal(page, 'packages/mcp-audit-server — Vitest (protocol, scanners, stdio stdout rỗng)', [b], '2.1-mcp-server/01-vitest-mcp.png');
  });

  test('02 origin guard 403 vs 200', async ({ page }) => {
    const cwd = path.join(REPO, 'packages/mcp-audit-server');
    const server = spawn('npm run start:http', { cwd, env: childEnv(), shell: true });
    let log = '';
    server.stdout.on('data', (d: Buffer) => (log += d.toString()));
    server.stderr.on('data', (d: Buffer) => (log += d.toString()));
    const startedAt = new Date().toLocaleString('vi-VN');
    try {
      await expect.poll(() => /listening/.test(log), { timeout: 30_000 }).toBe(true);
      const curl = (key: string, origin: string) =>
        run(
          key,
          `curl.exe -s -i -X POST http://127.0.0.1:3333/mcp -H "Origin: ${origin}" -H "Content-Type: application/json" -H "Accept: application/json, text/event-stream" --data-binary "@requests/01-audit-web.json"`,
          'packages/mcp-audit-server',
          'curl.exe',
          ['-s', '-i', '-X', 'POST', 'http://127.0.0.1:3333/mcp', '-H', `Origin: ${origin}`, '-H', 'Content-Type: application/json',
            '-H', 'Accept: application/json, text/event-stream', '--data-binary', '@requests/01-audit-web.json'],
        );
      const evil = curl('origin-evil', 'http://evil.example');
      const local = curl('origin-local', 'http://localhost:3333');
      expect(evil.output).toMatch(/HTTP\/1\.1 403/);
      expect(local.output).toMatch(/HTTP\/1\.1 200/);
      await new Promise((r) => setTimeout(r, 300));
      const serverBlock: CmdResult = {
        display: 'npm run start:http   (chạy nền, tự tắt sau khi curl xong)',
        cwd: 'packages/mcp-audit-server',
        output: stripAnsi(log).replace(/\r\n/g, '\n').trimEnd(),
        exit: 0,
        at: startedAt,
        exitLabel: '(server chạy nền; đã dừng bằng taskkill /T /F sau khi curl xong)',
      };
      await shootTerminal(page, 'MCP Streamable HTTP — Origin lạ → 403, localhost → 200', [serverBlock, evil, local], '2.1-mcp-server/02-origin-403.png');
    } finally {
      if (server.pid) spawnSync('taskkill', ['/pid', String(server.pid), '/T', '/F']);
    }
  });

  test('03 scan pass', async ({ page }) => {
    const b = npm('scan', '', ['--prefix', 'packages/mcp-audit-server', 'run', 'scan', '--', '--secrets', '../..', '--wcag', '../../apps/web/src']);
    expect(b.exit).toBe(0);
    await shootTerminal(page, 'mcp-audit-server scan — secret + WCAG trên repo thật', [b], '2.1-mcp-server/03-scan-pass.png');
  });
});

test.describe('2.2 qa agent', () => {
  test('01 vitest qa-agent', async ({ page }) => {
    const b = npx('qa-test', 'packages/qa-agent', ['vitest', 'run', '--reporter=verbose']);
    expect(b.exit).toBe(0);
    await shootTerminal(page, 'packages/qa-agent — Vitest (approval, isStepCount, sandbox, guard cú pháp, multi-round)', [b], '2.2-qa-agent/01-vitest-qa-agent.png');
  });

  test('02 live gemini run (excerpt of recorded log, NOT re-run)', async ({ page }) => {
    const md = readFileSync(path.join(OUT, '2.2-qa-agent', 'exercise-2.2-qa-run.md'), 'utf8').replace(/\r\n/g, '\n');
    const section = (heading: string) => {
      const start = md.indexOf(heading);
      const fence = /```text\n([\s\S]*?)```/.exec(md.slice(start));
      if (start < 0 || !fence?.[1]) throw new Error(`section not found: ${heading}`);
      return fence[1].trimEnd();
    };
    const at = 'log ghi ngày 2026-12-13 (Exercise 2.2)';
    const blocks: CmdResult[] = [
      { display: 'npm run qa   — Lần 1: TỪ CHỐI (trích nguyên văn)', cwd: 'packages/qa-agent', output: section('## Lần 1'), exit: 0, at, exitLabel: null },
      { display: 'npm run qa   — Lần 2b: DUYỆT, file được sửa (trích nguyên văn)', cwd: 'packages/qa-agent', output: section('## Lần 2b'), exit: 0, at, exitLabel: null },
    ];
    await shootTerminal(
      page,
      'Trích log THẬT từ docs/evidence/2.2-qa-agent/exercise-2.2-qa-run.md — không chạy lại Gemini',
      blocks,
      '2.2-qa-agent/02-live-gemini-run.png',
    );
  });
});

test.describe('3.1 ci gates', () => {
  test('01 + 02 GitHub Actions and demo PR (public, no login)', async ({ page }) => {
    await page.goto(GREEN_MAIN_RUN);
    await expect(page.getByText('quality (packages/qa-agent)').first()).toBeVisible({ timeout: 30_000 });
    await page.screenshot({ path: target('3.1-ci-gates/01-ci-green-main.png') });

    await page.goto(DEMO_PR_RUN);
    await expect(page.getByText('governance (secrets, WCAG, legacy patterns)').first()).toBeVisible({ timeout: 30_000 });
    await page.screenshot({ path: target('3.1-ci-gates/02-ci-blocked-demo-pr.png') });

    await page.goto(DEMO_PR);
    await expect(page.getByText('DO NOT MERGE: CI gate demo (planted defects)').first()).toBeVisible({ timeout: 30_000 });
    await page.screenshot({ path: target('3.1-ci-gates/02b-demo-pr-closed.png') });
  });

  test('03 playwright e2e', async ({ page }) => {
    const b = npm('e2e', 'apps/web', ['run', 'test:e2e']);
    expect(b.exit).toBe(0);
    await shootTerminal(page, 'apps/web — Playwright E2E + axe WCAG 2.2 AA', [b], '3.1-ci-gates/03-playwright-e2e.png');
  });

  test('04 AGENTS.md hierarchy', async ({ page }) => {
    const files = run('agents-files', 'git ls-files -- "*AGENTS.md"', '', 'git', ['ls-files', '--', '*AGENTS.md']);
    const heads = run('agents-heads', 'git grep -n -m1 "^# " -- "*AGENTS.md"', '', 'git', ['grep', '-n', '-m1', '^# ', '--', '*AGENTS.md']);
    expect(files.output.split('\n')).toHaveLength(5);
    await shootTerminal(page, 'AGENTS.md — file gốc + 4 file con (phân cấp theo package)', [files, heads], '3.1-ci-gates/04-agents-md-hierarchy.png');
  });
});

test.describe('3.2 career', () => {
  test('01 all gates summary', async ({ page }) => {
    const pick = (key: string, re: RegExp) => {
      const r = results.get(key);
      if (!r) throw new Error(`missing result ${key}`);
      return `${(re.exec(r.output)?.[0] ?? '(không tìm thấy dòng tổng)').trim()}   [exit ${r.exit}]`;
    };
    const vitest = /Tests\s+\d+ passed \(\d+\)/;
    const entries = run('audit-count', 'git grep -c "^### Entry" -- AI_FAILURE_AUDIT.md', '', 'git', ['grep', '-c', '^### Entry', '--', 'AI_FAILURE_AUDIT.md']);
    const summary: CmdResult = {
      display: 'tổng hợp từ các lệnh đã chạy ở trên trong cùng lần `npm run evidence`',
      cwd: '',
      at: new Date().toLocaleString('vi-VN'),
      exit: 0,
      exitLabel: null,
      output: [
        `apps/web                  npm test           ${pick('web-test', vitest)}`,
        `apps/api                  vitest run         ${pick('api-test', vitest)}`,
        `packages/mcp-audit-server vitest run         ${pick('mcp-test', vitest)}`,
        `packages/qa-agent         vitest run         ${pick('qa-test', vitest)}`,
        `apps/web                  npm run test:e2e   ${pick('e2e', /\d+ passed \([\d.]+m?s\)/)}`,
        `mcp-audit-server          npm run scan       ${pick('scan', /PASS: no findings/)}`,
        `apps/web                  npm run build      ${pick('web-build', /built in [\d.]+m?s/)}`,
      ].join('\n'),
    };
    await shootTerminal(page, 'Lab 6 — tổng hợp cổng kiểm chứng', [summary, entries], '3.2-career/01-all-gates-summary.png');
  });
});
