/**
 * Ảnh PNG bằng chứng cho docs/evidence/capstone-s3t-pulse — chạy: `npm run evidence` (trong capstone/tests/e2e).
 *
 * Nguyên tắc (giống apps/web/evidence/capture.evidence.ts của Lab 6):
 *  - Ảnh terminal: chạy lệnh thật bằng spawnSync, đưa stdout+stderr vào trang HTML kiểu terminal rồi chụp.
 *    Dòng đầu mỗi khối ghi thư mục + thời điểm + lệnh; dòng cuối ghi exit code thật.
 *  - Ảnh UI: bản build preview ở máy với đăng nhập giả của E2E; API mock bằng mockApi() của specs/fixtures.ts.
 *  - Ảnh live / GitHub: chỉ mở trang công khai, không đăng nhập, không bấm nút ghi dữ liệu.
 * Trước khi render, mọi đoạn text đi qua assertNoSecrets(); khớp mẫu secret -> dừng, không tạo ảnh.
 *
 * Thứ tự chạy khác số thứ tự ảnh: Playwright lồng bên trong (`npm test`) build lại apps/web/dist với cờ E2E,
 * nên phải chạy nó TRƯỚC `npm run build` + `npx lhci autorun` để Lighthouse đo đúng bản build thường.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { expect, mockApi, OWN_DOSSIER, PETITION, test } from '../specs/fixtures';

const REPO = path.resolve(process.cwd(), '../../..');
const OUT = path.join(REPO, 'docs', 'evidence', 'capstone-s3t-pulse');
const LIVE = 'https://s3t-pulse.vercel.app';
const WORKFLOW = 'https://github.com/ninitu123456/lab06/actions/workflows/s3t-pulse.yml';
const WORKFLOW_API = 'https://api.github.com/repos/ninitu123456/lab06/actions/workflows/s3t-pulse.yml/runs?per_page=1';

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
  /** null = khối tổng hợp/trích file, không có exit code thật để in. */
  exitLabel?: string | null;
}

/** Env cho tiến trình con: bỏ biến màu và biến nội bộ của Playwright để vitest/playwright lồng chạy sạch. */
function childEnv(): NodeJS.ProcessEnv {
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
const now = () => new Date().toLocaleString('vi-VN');

/** Chạy lệnh thật. `shell: true` cho npm/npx (.cmd trên Windows); git/curl gọi trực tiếp để mẫu không bị shell parse. */
function run(display: string, cwdRel: string, file: string, args: string[], shell = false): CmdResult {
  const at = now();
  const proc = spawnSync(shell ? `${file} ${args.join(' ')}` : file, shell ? [] : args, {
    cwd: path.join(REPO, cwdRel),
    env: childEnv(),
    shell,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  const output = stripAnsi(`${proc.stdout ?? ''}${proc.stderr ?? ''}${proc.error ? String(proc.error) : ''}`)
    .replace(/\r\n/g, '\n')
    .trimEnd();
  return { display, cwd: cwdRel, output, exit: proc.status ?? -1, at };
}

const npm = (cwd: string, args: string[]) => run(`npm ${args.join(' ')}`, cwd, 'npm', args, true);

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function target(file: string): string {
  mkdirSync(OUT, { recursive: true });
  return path.join(OUT, file);
}

async function shootTerminal(page: Page, title: string, blocks: CmdResult[], file: string): Promise<void> {
  const body = blocks
    .map((b) => {
      const exit =
        b.exitLabel === null
          ? ''
          : b.exitLabel
            ? `<div class="exit nz">${escapeHtml(b.exitLabel)}</div>`
            : `<div class="exit ${b.exit === 0 ? 'ok' : 'nz'}">exit code: ${b.exit}</div>`;
      return (
        `<div class="meta">lab06${b.cwd ? '/' + escapeHtml(b.cwd) : ''} · ${escapeHtml(b.at)}</div>` +
        `<div class="cmd">$ ${escapeHtml(b.display)}</div>` +
        `<pre>${escapeHtml(b.output || '(không có output)')}</pre>` +
        exit
      );
    })
    .join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{margin:0;background:#0d1117;color:#c9d1d9;font:14px/1.45 Consolas,"Cascadia Mono","DejaVu Sans Mono",monospace;min-height:720px}
    .bar{background:#161b22;padding:10px 16px;color:#8b949e;border-bottom:1px solid #30363d}
    .bar b{color:#e6edf3} .wrap{padding:12px 18px}
    .meta{color:#8b949e;margin-top:10px} .cmd{color:#7ee787;font-weight:bold}
    pre{margin:4px 0;white-space:pre-wrap;word-break:break-word} .exit{margin-bottom:8px} .ok{color:#7ee787} .nz{color:#ffa657}
  </style></head><body><div class="bar"><b>${escapeHtml(title)}</b></div><div class="wrap">${body}</div></body></html>`;
  assertNoSecrets(html, file);
  await page.setContent(html);
  await page.screenshot({ path: target(file), fullPage: true });
}

/** Ảnh UI: kiểm tra chữ đang hiển thị không chứa mẫu secret rồi mới chụp. */
async function shootPage(page: Page, file: string, fullPage = true): Promise<void> {
  assertNoSecrets(await page.locator('body').innerText(), file);
  await page.screenshot({ path: target(file), fullPage });
}

function expectGreen(blocks: CmdResult[]): void {
  for (const b of blocks) expect(b.exit, `${b.cwd}: ${b.display}\n${b.output.slice(-3000)}`).toBe(0);
}

test.describe.configure({ mode: 'serial' });

test.describe('terminal — lệnh thật, exit code thật', () => {
  test('04 e2e: 31 Playwright tests', async ({ page }) => {
    const e2e = npm('capstone/tests/e2e', ['test']);
    expectGreen([e2e]);
    expect(e2e.output).toMatch(/\b31 passed\b/);
    await shootTerminal(page, 'capstone/tests/e2e — Playwright + axe (31 test, API mock)', [e2e], '04-e2e-playwright.png');
  });

  test('01 web: typecheck · lint · test · build', async ({ page }) => {
    const blocks = ['typecheck', 'lint', 'test', 'build'].map((script) =>
      npm('capstone/apps/web', script === 'test' ? ['test'] : ['run', script]),
    );
    expectGreen(blocks);
    await shootTerminal(page, 'capstone/apps/web — typecheck · lint · test · build', blocks, '01-web-quality-gates.png');
  });

  test('05 web: lhci autorun (3 URL, desktop, median of 3)', async ({ page }) => {
    const lhci = run('npx lhci autorun', 'capstone/apps/web', 'npx', ['lhci', 'autorun'], true);
    expectGreen([lhci]);

    const manifestPath = path.join(REPO, 'capstone/apps/web/.lighthouseci/manifest.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Array<{
      url: string;
      isRepresentativeRun: boolean;
      summary: Record<string, number>;
    }>;
    const score = (value: number | undefined) => String(Math.round((value ?? 0) * 100)).padStart(5);
    const rows = manifest
      .filter((entry) => entry.isRepresentativeRun)
      .map((entry) => {
        const s = entry.summary;
        return `${new URL(entry.url).pathname.padEnd(10)}${score(s.performance)}${score(s.accessibility)}${score(s['best-practices'])}${score(s.seo)}`;
      });
    expect(rows).toHaveLength(3);
    const summary: CmdResult = {
      display: 'tóm tắt từ .lighthouseci/manifest.json (lần chạy đại diện = median của mỗi URL)',
      cwd: 'capstone/apps/web',
      at: now(),
      exit: 0,
      exitLabel: null,
      output: [`URL        Perf  A11y    BP   SEO`, ...rows].join('\n'),
    };
    await shootTerminal(page, 'capstone/apps/web — Lighthouse CI (>= 95 ở cả 4 hạng mục)', [lhci, summary], '05-lighthouse.png');
  });

  test('02 api: typecheck · lint · test', async ({ page }) => {
    const blocks = ['typecheck', 'lint', 'test'].map((script) =>
      npm('capstone/apps/api', script === 'test' ? ['test'] : ['run', script]),
    );
    expectGreen(blocks);
    await shootTerminal(page, 'capstone/apps/api — typecheck · lint · test', blocks, '02-api-quality-gates.png');
  });

  test('03 mcp-audit: typecheck · lint · test', async ({ page }) => {
    const blocks = ['typecheck', 'lint', 'test'].map((script) =>
      npm('capstone/packages/mcp-audit', script === 'test' ? ['test'] : ['run', script]),
    );
    expectGreen(blocks);
    await shootTerminal(page, 'capstone/packages/mcp-audit — typecheck · lint · test', blocks, '03-mcp-audit-quality-gates.png');
  });

  test('06 forbidden patterns: git grep finds nothing in capstone/apps', async ({ page }) => {
    // Ghép chuỗi lúc chạy: chính file này không được chứa nguyên văn các mẫu cấm.
    const patterns = [
      ['ReactDOM', '.render'],
      ['heroku', 'app'],
      ['gridfs', '-stream'],
      ['max', 'Steps'],
      ['server', '.tool('],
      ['SSEServer', 'Transport'],
    ].map((parts) => parts.join(''));
    const args = ['grep', '-n', '-F', ...patterns.flatMap((p) => ['-e', p]), '--', 'capstone/apps'];
    const grep = run(`git ${args.map((a) => (a.startsWith('-') || a === 'grep' ? a : `"${a}"`)).join(' ')}`, '', 'git', args);
    expect(grep.exit, grep.output).toBe(1); // git grep: exit 1 = không có dòng nào khớp
    expect(grep.output).toBe('');
    await shootTerminal(page, 'capstone/apps — không có mẫu cấm (git grep exit 1 = không khớp)', [grep], '06-forbidden-patterns.png');
  });

  test('07 live API health through the Vercel rewrite', async ({ page }) => {
    const health = run(`curl.exe -sS -i ${LIVE}/api/health`, '', 'curl.exe', ['-sS', '-i', `${LIVE}/api/health`]);
    expectGreen([health]);
    expect(health.output).toMatch(/^HTTP\/\S+ 200/m);
    expect(health.output).toContain('"ok":true');
    await shootTerminal(page, 'Production — GET /api/health (Vercel rewrite → Railway)', [health], '07-live-api-health.png');
  });
});

test.describe('UI — bản preview ở máy, API mock, đăng nhập giả của E2E', () => {
  test('08 + 09 home in light and dark theme', async ({ page }) => {
    await mockApi(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: /S3T Pulse/ })).toBeVisible();
    const toggle = page.getByRole('button', { name: 'Giao diện tối' });
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await shootPage(page, '08-home-light.png');

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await shootPage(page, '09-home-dark.png');
  });

  test('10 home at 320 CSS px without horizontal scroll', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await mockApi(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: /S3T Pulse/ })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await shootPage(page, '10-home-320.png');
  });

  test('11 dossiers filtered by "chung ket"', async ({ page }) => {
    await mockApi(page);
    await page.goto('/dossiers');
    const counter = page.getByText(/Hiển thị \d+\/\d+ hồ sơ/);
    await expect(counter).toHaveText('Hiển thị 3/3 hồ sơ');
    await page.getByLabel('Tìm kiếm').fill('chung ket');
    await expect(counter).toHaveText('Hiển thị 1/3 hồ sơ');
    await expect(page.getByRole('link', { name: OWN_DOSSIER.title })).toBeVisible();
    await shootPage(page, '11-dossiers-filter.png');
  });

  test('12 own dossier: edit form with an inline error', async ({ page }) => {
    await mockApi(page);
    await page.goto(`/dossier/${OWN_DOSSIER._id}`);
    await expect(page.getByRole('heading', { level: 1, name: OWN_DOSSIER.title })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Chỉnh sửa hồ sơ' })).toBeVisible();
    const title = page.getByLabel('Tiêu đề');
    await title.fill('ab');
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click();
    await expect(title).toBeFocused();
    await expect(title).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByText('Tiêu đề cần từ 3 đến 140 ký tự')).toBeVisible();
    await shootPage(page, '12-dossier-edit-inline-error.png');
  });

  test('13 + 14 petition before and after signing', async ({ page }) => {
    const api = await mockApi(page);
    await page.goto('/petition');
    const card = page.getByRole('article', { name: PETITION.title });
    await expect(card).toContainText('10 / 1.000 chữ ký');
    const sign = card.getByRole('button', { name: 'Ký tên ủng hộ' });
    await expect(sign).toBeVisible();
    await shootPage(page, '13-petition-before.png');

    await sign.click();
    await expect(card.getByRole('button', { name: 'Bạn đã ký ✓' })).toBeVisible();
    await expect(card).toContainText('11 / 1.000 chữ ký');
    expect(api.signCalls).toBe(1);
    await page.mouse.move(0, 0); // bỏ trạng thái hover trên nút trước khi chụp
    await shootPage(page, '14-petition-signed.png');
  });

  test('15 Man Dan FC tracker', async ({ page }) => {
    await mockApi(page);
    await page.goto('/tracker');
    await expect(page.getByRole('region', { name: 'Chuỗi thua hiện tại của Man Dan FC' })).toContainText(
      '5 trận thua liên tiếp',
    );
    await expect(page.getByRole('table').first()).toBeVisible();
    const current = page.getByRole('row').and(page.locator('[aria-current="true"]'));
    await expect(current).toHaveCount(1);
    await expect(current).toContainText('Man Dan FC');
    await shootPage(page, '15-tracker.png');
  });

  test('16 + 17 WebMCP playground: read tool, then the consent dialog', async ({ page }) => {
    const api = await mockApi(page);
    await page.goto('/agent');
    await expect(page.getByRole('heading', { level: 1, name: 'Trợ lý WebMCP' })).toBeVisible();
    const output = page.locator('figure', { hasText: 'Kết quả trả về cho agent' }).locator('pre');
    const runTool = async (name: string, input: unknown) => {
      await page.getByLabel('Tool', { exact: true }).selectOption(name);
      await page.getByLabel('Input (JSON)').fill(JSON.stringify(input));
      await page.getByRole('button', { name: 'Chạy tool' }).click();
    };

    await runTool('get_man_dan_crisis', {});
    await expect(output).toContainText('"currentLosingStreak": 5');
    await shootPage(page, '16-agent-read-tool.png');

    await runTool('sign_petition', { petitionId: PETITION._id });
    const dialog = page.getByRole('dialog', { name: 'Trợ lý AI muốn ký petition thay bạn' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(PETITION.title);
    await expect(dialog.getByRole('button', { name: 'Từ chối' })).toBeFocused();
    await shootPage(page, '17-agent-consent-dialog.png', false);

    await page.keyboard.press('Escape');
    await expect(output).toContainText('USER_DECLINED');
    expect(api.signCalls).toBe(0);
  });

  test('18 reels with telemetry HUD (needs ffmpeg)', async ({ page }, testInfo) => {
    const probe = spawnSync('ffmpeg', ['-hide_banner', '-version'], { encoding: 'utf8' });
    test.skip(probe.status !== 0, 'ffmpeg không có trong PATH: không tạo được video H.264 thử nghiệm (xem README bằng chứng)');

    // Video giả (testsrc) chỉ nằm trong test-results, không bao giờ commit.
    const videoDir = testInfo.outputPath('reel');
    mkdirSync(videoDir, { recursive: true });
    const video = path.join(videoDir, 'testsrc-1280x720-60fps.mp4');
    const poster = path.join(videoDir, 'poster.jpg');
    const encode = spawnSync(
      'ffmpeg',
      ['-y', '-f', 'lavfi', '-i', 'testsrc=size=1280x720:rate=60', '-t', '4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', video],
      { encoding: 'utf8' },
    );
    expect(encode.status, encode.stderr).toBe(0);
    const still = spawnSync('ffmpeg', ['-y', '-i', video, '-frames:v', '1', poster], { encoding: 'utf8' });
    expect(still.status, still.stderr).toBe(0);
    expect(existsSync(video)).toBe(true);

    // Import động: chỉ test này phụ thuộc vào mã nguồn web (telemetry giả lập tất định).
    const { generateSampleTelemetry } = await import('../../../apps/web/src/features/reels/telemetry');
    const origin = String(testInfo.project.use.baseURL);
    const summary = {
      _id: `${'e'.repeat(23)}1`,
      title: 'Handcam testsrc 60fps (video thử nghiệm)',
      videoUrl: `${origin}/__evidence/reel.mp4`,
      posterUrl: `${origin}/__evidence/poster.jpg`,
      width: 1280,
      height: 720,
      durationSec: 4,
    };
    const reel = { ...summary, telemetry: generateSampleTelemetry(4) };

    await mockApi(page);
    // Đăng ký sau mockApi -> được ưu tiên hơn route chung **/api/v2/** của mockApi.
    await page.route('**/api/v2/reels', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([summary]) }),
    );
    await page.route(`**/api/v2/reels/${reel._id}`, (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(reel) }),
    );
    await page.route('**/__evidence/reel.mp4', (route) => route.fulfill({ status: 200, contentType: 'video/mp4', path: video }));
    await page.route('**/__evidence/poster.jpg', (route) => route.fulfill({ status: 200, contentType: 'image/jpeg', path: poster }));

    await page.goto('/reels');
    await expect(page.getByRole('heading', { level: 1, name: 'Reels Handcam' })).toBeVisible();
    await expect(page.getByText(/Telemetry 240 khung/)).toBeVisible();
    const player = page.locator('video');
    await expect.poll(() => player.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThanOrEqual(1);
    await player.evaluate(
      (v: HTMLVideoElement) =>
        new Promise<void>((resolve) => {
          v.addEventListener('seeked', () => resolve(), { once: true });
          v.currentTime = 0.3;
        }),
    );
    await expect(page.locator('.reel-player__stage canvas')).toBeVisible();
    await page.waitForTimeout(300); // HUD vẽ theo requestVideoFrameCallback / rAF
    await shootPage(page, '18-reels-hud.png');
  });
});

test.describe('live / GitHub — trang công khai, không đăng nhập', () => {
  test('19 production home (read only)', async ({ page }) => {
    await page.goto(LIVE);
    await expect(page.getByRole('heading', { level: 1, name: /S3T Pulse/ })).toBeVisible({ timeout: 30_000 });
    await shootPage(page, '19-live-home.png');
  });

  test('20 GitHub Actions: latest S3T Pulse run is green', async ({ page, request }) => {
    const response = await request.get(WORKFLOW_API, { headers: { Accept: 'application/vnd.github+json' } });
    expect(response.ok()).toBe(true);
    const latest = ((await response.json()) as { workflow_runs: Array<{ status: string; conclusion: string | null; run_number: number }> })
      .workflow_runs[0];
    expect(latest?.status).toBe('completed');
    expect(latest?.conclusion).toBe('success');

    await page.goto(WORKFLOW);
    await expect(page.getByRole('heading', { name: 'S3T Pulse CI/CD' }).first()).toBeVisible({ timeout: 30_000 });
    // Dòng đầu danh sách = run mới nhất theo API; lần chạy thủ công không hiện SHA nên so theo số run.
    const rows = page.getByRole('list', { name: 'Workflow runs for S3T Pulse CI/CD' }).getByRole('listitem');
    await expect(rows.first()).toHaveAccessibleName(new RegExp('^completed successfully: Run ' + latest!.run_number + ' of S3T Pulse CI/CD'));
    await shootPage(page, '20-github-actions.png', false);
  });
});
