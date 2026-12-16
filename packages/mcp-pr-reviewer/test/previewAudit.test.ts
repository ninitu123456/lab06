import { createServer } from 'node:http';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { assertPreviewUrl } from '../src/lib/browser.js';
import { findUnnamedControls, PreviewAuditSchema } from '../src/lib/previewAudit.js';
import { connect, listen } from './helpers.js';

const page = (body: string, head = '') =>
  `<!doctype html><html lang="vi"><head><title>Preview</title>${head}</head><body>${body}</body></html>`;

/** Dịch vụ nội bộ mà trang độc hại thử gọi tới. */
const outsideHits: string[] = [];
let preview: Awaited<ReturnType<typeof listen>>;
let outside: Awaited<ReturnType<typeof listen>>;

beforeAll(async () => {
  outside = await listen(
    createServer((req, res) => {
      outsideHits.push(req.url ?? '');
      res.writeHead(200, { 'Access-Control-Allow-Origin': '*' }).end('secret');
    }),
  );
  const pages: Record<string, string> = {
    '/good': page('<main><h1>Xin chào</h1><button type="button">Đăng nhập</button></main>'),
    '/bad': page('<main><h1>Lỗi</h1><button type="button"><svg width="24" height="24"></svg></button><img src="/x.png"></main>'),
    '/alert': page('<main><h1>Hộp thoại</h1></main><script>alert("chờ bấm")</script>'),
    '/leak': page(
      `<main><h1>Dò mạng nội bộ</h1></main><script>
        fetch('${outside.url}/fetch').catch(() => {});
        new Image().src = '${outside.url}/image';
      </script>`,
    ),
  };
  preview = await listen(
    createServer((req, res) => {
      const body = pages[req.url ?? ''];
      res.writeHead(body ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8' }).end(body ?? 'not found');
    }),
  );
});
afterAll(() => Promise.all([preview.close(), outside.close()]));
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

async function audit(url: string) {
  const client = await connect({ previewOrigins: [preview.url] });
  const result = await client.callTool({ name: 'audit_preview_a11y', arguments: { url } });
  await client.close();
  return result;
}

describe('audit_preview_a11y in real Chromium', () => {
  it('finds planted defects with axe and in the accessibility tree', async () => {
    const result = PreviewAuditSchema.parse((await audit(`${preview.url}/bad`)).structuredContent);
    expect(result.violations.map((item) => item.rule).sort()).toEqual(['button-name', 'image-alt']);
    expect(result.violations[0]).toMatchObject({ node_count: 1, wcag: expect.arrayContaining(['wcag412']) });
    expect(result.unnamed_controls).toEqual([{ role: 'button', line: expect.any(Number) }]);
  });

  it('reports nothing for an accessible page and includes its snapshot', async () => {
    const result = PreviewAuditSchema.parse((await audit(`${preview.url}/good`)).structuredContent);
    expect(result).toMatchObject({ violations: [], unnamed_controls: [] });
    expect(result.aria_snapshot).toContain('button "Đăng nhập"');
  });

  it('is not stopped by a dialog', async () => {
    expect((await audit(`${preview.url}/alert`)).isError).toBeFalsy();
  });

  it('keeps page code away from every other address', async () => {
    expect((await audit(`${preview.url}/leak`)).isError).toBeFalsy();
    expect(outsideHits).toEqual([]);
  });

  it('reports a missing page as an error, not as an accessible page', async () => {
    const result = await audit(`${preview.url}/nothing-here`);
    expect(result.isError).toBe(true);
    expect(JSON.stringify(result)).toContain('HTTP 404');
  });
});

describe('assertPreviewUrl', () => {
  const allowed = ['http://127.0.0.1:4173'];

  it('accepts any path of an allowed preview', () => {
    expect(assertPreviewUrl('http://127.0.0.1:4173/a?b=1', allowed).pathname).toBe('/a');
  });

  it.each([
    'http://127.0.0.1:4174/',
    'https://127.0.0.1:4173/',
    'http://127.0.0.1:4173.evil.example/',
    'http://127.0.0.1:4173@evil.example/',
    'http://evil.example@127.0.0.1:4173/',
    'http://169.254.169.254/latest/meta-data',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'not a url',
  ])('refuses %s', (url) => {
    expect(() => assertPreviewUrl(url, allowed)).toThrow('not an allowed preview');
  });
});

describe('findUnnamedControls', () => {
  it('separates named from unnamed controls', () => {
    const snapshot = ['- button "Lưu"', '- button', '- link [disabled]:', '  - /url: "#"', '- heading "X" [level=1]'].join('\n');
    expect(findUnnamedControls(snapshot)).toEqual([
      { role: 'button', line: 2 },
      { role: 'link', line: 3 },
    ]);
  });
});
