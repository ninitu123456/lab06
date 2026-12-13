import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { walkFiles } from './walk.js';

export type WcagIssueKind = 'clickable-non-button' | 'button-missing-type' | 'button-no-accessible-name';

export interface WcagFinding {
  file: string;
  line: number;
  kind: WcagIssueKind;
  excerpt: string;
  rule: string; // tiêu chí WCAG 2.2 liên quan
}

// Thuộc tính JSX có thể chứa {...} lồng nhau với "=>" bên trong (onClick={() => go()}),
// nên KHÔNG được dùng [^>]* — dấu ">" của arrow function sẽ cắt thẻ sai chỗ.
const ATTRS = String.raw`(?:[^>{}]|\{(?:[^{}]|\{[^{}]*\})*\})*`;
const CLICKABLE_NON_BUTTON = new RegExp(String.raw`<(div|span|li|img|p|section)\b(${ATTRS})>`, 'g');
const BUTTON_ELEMENT = new RegExp(String.raw`<button\b(${ATTRS})>([\s\S]*?)<\/button>`, 'g');

const lineOf = (source: string, index: number): number => source.slice(0, index).split('\n').length;
const short = (text: string): string => text.replace(/\s+/g, ' ').trim().slice(0, 100);

/**
 * Xoá comment (/* ... *\/, {/* ... *\/} và // ...) nhưng GIỮ nguyên ký tự xuống dòng,
 * để code mẫu nằm trong comment không bị báo nhầm và số dòng vẫn đúng.
 */
export function stripComments(source: string): string {
  const blank = (text: string) => text.replace(/[^\n]/g, ' ');
  return source
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/(^|[^:'"`])\/\/[^\n]*/g, (match, prefix: string) => prefix + blank(match.slice(prefix.length)));
}

/** Phân tích tĩnh 1 file JSX/TSX (hàm thuần -> dễ test). */
export function auditJsxSource(rawSource: string, file: string): WcagFinding[] {
  const findings: WcagFinding[] = [];
  const source = stripComments(rawSource);

  // (1) <div|span|li|img|p onClick> -> không focus/Enter/Space được bằng bàn phím.
  for (const match of source.matchAll(CLICKABLE_NON_BUTTON)) {
    if (!/\bonClick\s*=/.test(match[2] ?? '')) continue;
    findings.push({
      file,
      line: lineOf(source, match.index),
      kind: 'clickable-non-button',
      excerpt: short(match[0]),
      rule: 'WCAG 2.1.1 Keyboard / 4.1.2 Name, Role, Value — dùng <button type="button">',
    });
  }

  // (2) + (3) Kiểm tra từng <button>...</button>.
  for (const match of source.matchAll(BUTTON_ELEMENT)) {
    const attrs = match[1] ?? '';
    const children = match[2] ?? '';
    const line = lineOf(source, match.index);

    if (!/\btype\s*=/.test(attrs)) {
      findings.push({
        file,
        line,
        kind: 'button-missing-type',
        excerpt: short(`<button${attrs}>`),
        rule: 'HTML: <button> mặc định type="submit" — khai báo type tường minh',
      });
    }

    const hasAriaName = /\baria-label(?:ledby)?\s*=/.test(attrs);
    // Bỏ thẻ con, giữ chuỗi trong {...} (ví dụ {liked ? 'Đã thích' : 'Thích'}) rồi tìm chữ cái.
    const visibleText = children.replace(/<[^>]*>/g, ' ');
    const hasText = /\p{L}/u.test(visibleText);
    if (!hasAriaName && !hasText) {
      findings.push({
        file,
        line,
        kind: 'button-no-accessible-name',
        excerpt: short(match[0]),
        rule: 'WCAG 4.1.2 Name, Role, Value — nút chỉ có icon phải có aria-label',
      });
    }
  }
  return findings;
}

export async function scanWcagButtons(dir: string): Promise<WcagFinding[]> {
  const root = path.resolve(dir);
  const files = await walkFiles(root, (file) => /\.(tsx|jsx)$/.test(file) && !/\.test\.(tsx|jsx)$/.test(file));
  const findings: WcagFinding[] = [];
  for (const file of files) {
    findings.push(...auditJsxSource(await readFile(file, 'utf8'), path.relative(root, file)));
  }
  return findings;
}