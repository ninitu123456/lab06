import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { scanEnvLeaks } from '../src/scanners/envLeaks.js';
import { auditJsxSource } from '../src/scanners/wcagButtons.js';

// Secret giả được GHÉP lúc chạy test -> không có chuỗi secret nào nằm nguyên trong repo.
const FAKE_SECRET = ['not', 'a', 'real', 'secret', '42'].join('-');
const FAKE_PEM = ['-----BEGIN', 'PRIVATE', 'KEY-----'].join(' ');

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'mcp-audit-'));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('scanEnvLeaks', () => {
  it('returns no findings for a clean project', async () => {
    await writeFile(path.join(dir, 'index.ts'), "export const url = '/api/v2/posts';\n");
    expect(await scanEnvLeaks(dir)).toEqual([]);
  });

  it('detects a planted hardcoded secret without echoing its value', async () => {
    await writeFile(path.join(dir, 'config.ts'), `export const cfg = { api_secret: '${FAKE_SECRET}' };\n`);
    const findings = await scanEnvLeaks(dir);
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ file: 'config.ts', line: 1, kind: 'hardcoded-secret' });
    expect(findings[0]?.excerpt).not.toContain(FAKE_SECRET);
  });

  it('detects private keys, Heroku URLs and VITE_ secrets', async () => {
    await writeFile(
      path.join(dir, 'bad.js'),
      [`const k = "${FAKE_PEM}";`, "fetch('https://old-app.herokuapp.com/posts');", 'import.meta.env.VITE_CLOUDINARY_API_SECRET;'].join('\n'),
    );
    const kinds = (await scanEnvLeaks(dir)).map((f) => f.kind).sort();
    expect(kinds).toEqual(['heroku-url', 'private-key', 'vite-secret-env']);
  });

  it('skips node_modules and dist', async () => {
    await mkdir(path.join(dir, 'node_modules'));
    await writeFile(path.join(dir, 'node_modules', 'lib.js'), `password = '${FAKE_SECRET}'`);
    expect(await scanEnvLeaks(dir)).toEqual([]);
  });

  it('throws on a missing directory (tool turns this into isError)', async () => {
    await expect(scanEnvLeaks(path.join(dir, 'does-not-exist'))).rejects.toThrow();
  });
});

describe('auditJsxSource', () => {
  it('passes semantic, typed, labelled buttons', () => {
    const src = `<button type="button" aria-pressed={liked} onClick={toggle}>{liked ? 'Đã thích' : 'Thích'}</button>`;
    expect(auditJsxSource(src, 'Ok.tsx')).toEqual([]);
  });

  it('flags a clickable <div> (legacy post__option)', () => {
    const src = `\n<div className="post__option" onClick={like}>Like</div>`;
    expect(auditJsxSource(src, 'Post.tsx')).toEqual([
      expect.objectContaining({ kind: 'clickable-non-button', line: 2 }),
    ]);
  });

  it('flags an icon-only button without aria-label and without type', () => {
    const kinds = auditJsxSource(`<button onClick={close}><svg /></button>`, 'Close.tsx').map((f) => f.kind).sort();
    expect(kinds).toEqual(['button-missing-type', 'button-no-accessible-name']);
  });

  it('accepts an icon-only button that has aria-label', () => {
    expect(auditJsxSource(`<button type="button" aria-label="Đóng"><svg /></button>`, 'Close.tsx')).toEqual([]);
  });
});

describe('auditJsxSource — comments', () => {
  it('ignores legacy examples written inside JSX comments and keeps line numbers', () => {
    const src = [
      '{/* Legacy: <div className="post__option" onClick=...>',
      '    Modern: <button> thật + aria-pressed */}',
      '<button type="button" aria-label="Thích">♥</button>',
      '<span onClick={go}>Go</span>',
    ].join('\n');
    expect(auditJsxSource(src, 'PostCard.tsx')).toEqual([
      expect.objectContaining({ kind: 'clickable-non-button', line: 4 }),
    ]);
  });
});

describe('scanEnvLeaks — test files', () => {
  it('skips *.test.ts files that intentionally contain fake secrets', async () => {
    await writeFile(path.join(dir, 'leak.test.ts'), `const password = '${FAKE_SECRET}';\n`);
    expect(await scanEnvLeaks(dir)).toEqual([]);
  });
});

describe('auditJsxSource — arrow functions in attributes', () => {
  it('does not cut the tag at the ">" of an inline arrow function', () => {
    const src = [
      '<div className="like" onMouseEnter={() => hover()} onClick={() => like()}>',
      "  <button onClick={() => close({ force: true })}><svg /></button>",
      '</div>',
    ].join('\n');
    const kinds = auditJsxSource(src, 'Planted.tsx').map((f) => `${f.line}:${f.kind}`).sort();
    expect(kinds).toEqual(['1:clickable-non-button', '2:button-missing-type', '2:button-no-accessible-name']);
  });
});