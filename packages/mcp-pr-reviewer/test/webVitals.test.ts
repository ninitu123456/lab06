import { createServer } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebVitalsSchema } from '../src/lib/webVitals.js';
import { connect, listen } from './helpers.js';

const page = (body: string) =>
  `<!doctype html><html lang="vi"><head><title>Preview</title></head><body><main><h1>Trang thử</h1>${body}</main></body></html>`;
const block = (ms: number) => `const end = performance.now() + ${ms}; while (performance.now() < end);`;

const PAGES: Record<string, string> = {
  '/fast': page('<button id="go">Bấm</button><script>go.onclick = () => { go.textContent = "Xong"; };</script>'),
  '/slow': page(`<button id="go">Bấm</button><script>go.onclick = () => { ${block(300)} go.textContent = "Xong"; };</script>`),
  '/shift': page(`<p id="text">${'Nội dung '.repeat(200)}</p>
    <script>setTimeout(() => text.insertAdjacentHTML('beforebegin', '<div style="height:400px">Quảng cáo</div>'), 200);</script>`),
  '/dialog': page(`<button id="show">Mở</button><button id="next">Kế tiếp</button><dialog id="box"><p>Hộp thoại</p></dialog>
    <script>document.getElementById('show').onclick = () => box.showModal();</script>`),
  '/leave': page('<button id="go">Đi</button><script>go.onclick = () => { location.href = "/fast"; };</script>'),
};

let preview: Awaited<ReturnType<typeof listen>>;
beforeAll(async () => {
  preview = await listen(
    createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(PAGES[req.url ?? ''] ?? '');
    }),
  );
});
afterAll(() => preview.close());

async function measure(path: string) {
  const client = await connect({ previewOrigins: [preview.url] });
  const result = await client.callTool({ name: 'measure_web_vitals', arguments: { url: `${preview.url}${path}` } });
  await client.close();
  return WebVitalsSchema.parse(result.structuredContent);
}

describe('measure_web_vitals in real Chromium', () => {
  it('measures a slow click handler as INP and names the button', async () => {
    const slow = await measure('/slow');
    expect(slow.inp_ms).toBeGreaterThanOrEqual(300);
    expect(slow.inp_element).toContain('#go');
    const fast = await measure('/fast');
    expect(fast.interactions).toBe(1);
    expect(fast.inp_ms ?? 0).toBeLessThan(200);
  });

  it('measures LCP, and layout shift when content is pushed down', async () => {
    const shifted = await measure('/shift');
    expect(shifted.lcp_ms).toBeGreaterThan(0);
    expect(shifted.cls).toBeGreaterThan(0.1);
    expect(shifted).toMatchObject({ interactions: 0, inp_ms: null, inp_element: null });
  });

  it('closes a dialog so the next buttons can be clicked too', async () => {
    expect((await measure('/dialog')).interactions).toBe(2);
  });

  it('keeps measuring the page when a button tries to leave it', async () => {
    const result = await measure('/leave');
    expect(result.interactions).toBe(1);
    expect(result.lcp_ms).toBeGreaterThan(0);
  });
});
