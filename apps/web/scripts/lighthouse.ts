/**
 * Lighthouse (mobile) cho bản build, ở cả hai theme: `npm run lighthouse`
 * Trang chạy với dữ liệu mẫu ở máy, không gọi Firebase, Cloudinary hay Pusher thật.
 * Ghi lighthouse-<theme>.html và lighthouse-scores.txt vào thư mục truyền vào, mặc định node_modules/.lighthouse/.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';
import lighthouse from 'lighthouse';

const OUT = path.resolve(process.argv[2] ?? 'node_modules/.lighthouse');
const DIST = path.resolve('node_modules/.lighthouse-dist');
const DEBUG_PORT = 9333;
const MINIMUM = { performance: 90, accessibility: 100, 'best-practices': 90, seo: 90 } as const;

// Giá trị GIẢ, giống playwright.config.ts. Biến môi trường được Vite ưu tiên hơn file .env.
const env = {
  ...process.env,
  VITE_FIREBASE_API_KEY: 'lighthouse-placeholder',
  VITE_FIREBASE_AUTH_DOMAIN: 'lighthouse-placeholder.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 'lighthouse-placeholder',
  VITE_FIREBASE_APP_ID: '1:000000000000:web:lighthouse',
  VITE_PUSHER_KEY: 'lighthouse-placeholder',
  VITE_PUSHER_CLUSTER: 'ap1',
};
const build = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', DIST, '--emptyOutDir'], {
  env,
  stdio: 'inherit',
});
if (build.status !== 0) process.exit(1);

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
};
const IMAGE =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420"><rect width="640" height="420" fill="#334155"/></svg>';

const server = createServer((req, res) => {
  const { pathname } = new URL(req.url ?? '/', 'http://localhost');
  const origin = `http://${req.headers.host}`;
  const send = (type: string, body: string | Buffer) => {
    res.writeHead(200, { 'Content-Type': type, 'Content-Encoding': 'gzip', 'Cache-Control': 'public, max-age=31536000' });
    res.end(gzipSync(body));
  };
  const record = (id: number) => ({
    _id: `665f0000000000000000000${id}`,
    authorUid: `uid-${id}`,
    username: `nguoi_dang_${id}`,
    caption: `Bằng chứng số ${id}`,
    mediaUrl: `${origin}/sample.svg`,
    createdAt: '2026-12-12T05:00:00.000Z',
    expiresAt: '2099-12-31T00:00:00.000Z',
  });
  if (pathname.startsWith('/api/v2/')) return send('application/json', JSON.stringify([record(1), record(2)]));
  if (pathname === '/sample.svg') return send(TYPES['.svg']!, IMAGE);
  const file = path.join(DIST, pathname === '/' ? 'index.html' : path.normalize(pathname));
  try {
    send(TYPES[path.extname(file)] ?? 'application/octet-stream', readFileSync(file));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;

mkdirSync(OUT, { recursive: true });
const lines: string[] = [];
let passed = true;
for (const theme of ['light', 'dark'] as const) {
  const browser = await chromium.launch({
    channel: 'chromium',
    args: [
      `--remote-debugging-port=${DEBUG_PORT}`,
      // 0 = tối, 1 = sáng: giả lập lựa chọn của hệ điều hành.
      `--blink-settings=preferredColorScheme=${theme === 'dark' ? 0 : 1}`,
    ],
  });
  try {
    const result = await lighthouse(url, {
      port: DEBUG_PORT,
      output: 'html',
      logLevel: 'error',
      onlyCategories: Object.keys(MINIMUM),
      blockedUrlPatterns: ['*pusher.com*'],
    });
    if (!result) throw new Error('Lighthouse returned no result');
    const { lhr, report } = result;
    writeFileSync(path.join(OUT, `lighthouse-${theme}.html`), String(report));
    const scores = Object.entries(MINIMUM).map(([id, minimum]) => {
      const score = Math.round((lhr.categories[id]?.score ?? 0) * 100);
      if (score < minimum) passed = false;
      return `${id} ${score} (>= ${minimum})`;
    });
    const contrast = lhr.audits['color-contrast'];
    lines.push(`${theme}: ${scores.join(', ')}`, `  color-contrast: ${contrast?.score === 1 ? 'pass' : 'FAIL'}`);
    for (const category of Object.values(lhr.categories)) {
      for (const { id, weight } of category.auditRefs) {
        const audit = lhr.audits[id];
        if (weight > 0 && audit && audit.score !== null && audit.score < 0.9) {
          lines.push(`  ${category.id} / ${id}: ${audit.displayValue ?? audit.title}`);
        }
      }
    }
  } finally {
    await browser.close();
  }
}
server.close();
const report = `Lighthouse, mobile, production build\n\n${lines.join('\n')}\n\n${passed ? 'PASS' : 'FAIL'}\n`;
writeFileSync(path.join(OUT, 'lighthouse-scores.txt'), report);
process.stdout.write(report);
process.exit(passed ? 0 : 1);
