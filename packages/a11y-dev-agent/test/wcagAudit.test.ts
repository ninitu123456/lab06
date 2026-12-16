import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertAllowedUrl, auditUrl, parseUnnamedControls } from '../src/lib/wcagAudit.js';

describe('assertAllowedUrl (SSRF guard)', () => {
  it('accepts localhost URLs', () => {
    expect(assertAllowedUrl('http://localhost:5173/').hostname).toBe('localhost');
    expect(assertAllowedUrl('http://127.0.0.1:4173/feed').pathname).toBe('/feed');
  });

  it('rejects remote hosts, non-http schemes and garbage', () => {
    expect(() => assertAllowedUrl('https://example.com/')).toThrow('Host not allowed');
    expect(() => assertAllowedUrl('file:///etc/passwd')).toThrow('Only http(s)');
    expect(() => assertAllowedUrl('not a url')).toThrow('Invalid URL');
  });

  it('honours an explicit allow-list', () => {
    expect(assertAllowedUrl('https://staging.example.com/', ['staging.example.com']).hostname).toBe(
      'staging.example.com',
    );
  });
});

describe('parseUnnamedControls (ARIA snapshot)', () => {
  it('finds interactive roles without an accessible name', () => {
    const snapshot = [
      '- banner:',
      '  - heading "S3T Evidence Feed" [level=1]',
      '  - button "Đăng nhập"',
      '  - button',
      '  - button [disabled]',
      '- main:',
      '  - link:',
      '    - /url: /x',
      '  - textbox "Mô tả"',
      '  - textbox',
    ].join('\n');

    expect(parseUnnamedControls(snapshot)).toEqual([
      { role: 'button', line: 4, text: '- button' },
      { role: 'button', line: 5, text: '- button [disabled]' },
      { role: 'link', line: 7, text: '- link:' },
      { role: 'textbox', line: 10, text: '- textbox' },
    ]);
  });

  it('returns nothing for a fully named tree', () => {
    expect(parseUnnamedControls('- button "OK"\n- link "Trang chủ":\n  - /url: /')).toEqual([]);
  });
});

// ---- Tích hợp: Chromium thật trên trang HTML tạm (bỏ qua bằng A11Y_SKIP_BROWSER=true) ----
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
const BAD_PAGE = `<!doctype html><html lang="vi"><head><title>Bad fixture</title></head><body>
<main><h1>Bad</h1><img src="${PIXEL}"><button></button><a href="/x"></a></main></body></html>`;
const GOOD_PAGE = `<!doctype html><html lang="vi"><head><title>Good fixture</title></head><body>
<main><h1>Good</h1><img src="${PIXEL}" alt="Ảnh minh hoạ"><button type="button">Gửi</button>
<a href="/x">Trang X</a></main></body></html>`;

describe.skipIf(process.env.A11Y_SKIP_BROWSER === 'true')('auditUrl (real Chromium)', () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(req.url === '/good' ? GOOD_PAGE : BAD_PAGE);
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('reports axe violations and unnamed controls on a broken page', async () => {
    const result = await auditUrl(`${baseUrl}/bad`);
    expect(result.passed).toBe(false);
    expect(result.title).toBe('Bad fixture');
    const ids = result.violations.map((v) => v.id);
    expect(ids).toEqual(expect.arrayContaining(['image-alt', 'button-name', 'link-name']));
    expect(result.unnamedControls.map((c) => c.role)).toContain('button');
  }, 60_000);

  it('passes an accessible page', async () => {
    const result = await auditUrl(`${baseUrl}/good`);
    expect(result.violations).toEqual([]);
    expect(result.unnamedControls).toEqual([]);
    expect(result.passed).toBe(true);
    expect(result.ariaSnapshot).toContain('button "Gửi"');
  }, 60_000);
});