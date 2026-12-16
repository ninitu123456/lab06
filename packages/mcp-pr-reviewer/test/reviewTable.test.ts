import { describe, expect, it } from 'vitest';
import { codeSpan, escapeMarkdown } from '../src/reviewer/markdown.js';
import { findMeasuredIssues } from '../src/reviewer/measurements.js';
import { COMMENT_MARKER, renderReview, type ReviewInput } from '../src/reviewer/reviewTable.js';
import type { Finding } from '../src/reviewer/schema.js';
import { snapshot } from './helpers.js';

const measurements = { head: snapshot({ rules: { 'button-name': 1 }, inp: 300 }), base: snapshot() };
const render = (findings: Finding[] | undefined, over: Partial<ReviewInput> = {}) =>
  renderReview({
    headSha: 'abcdef1234567890',
    changedPaths: ['apps/web/src/App.tsx'],
    measurements,
    issues: findMeasuredIssues(measurements),
    notes: [],
    ...(findings ? { ai: { model: 'gemini-3.8-flash', review: { summary: 'Tóm tắt.', findings } } } : {}),
    ...over,
  });
const finding = (over: Partial<Finding> = {}): Finding => ({
  kind: 'suggestion',
  severity: 'low',
  title: 'Tên biến',
  recommendation: 'Đổi tên.',
  ...over,
});

describe('renderReview', () => {
  it('lists regressions first, shows before and after, and asks for a human', () => {
    const markdown = render([finding()]);
    expect(markdown.startsWith(COMMENT_MARKER)).toBe(true);
    expect(markdown).toContain('2 regression');
    expect(markdown).toContain('| Loại | Mức độ | File | Vấn đề | Đề xuất |');
    expect(markdown.indexOf('button-name')).toBeLessThan(markdown.indexOf('Tên biến'));
    expect(markdown).toContain('| INP | 40 ms | 300 ms | ≤ 200 ms |');
    expect(markdown).toContain('Cần một maintainer xem và duyệt trước khi merge.');
  });

  it('lets the model explain a measured issue but not downgrade or duplicate it', () => {
    const markdown = render([
      finding({
        measured_id: 'a11y:button-name',
        kind: 'suggestion',
        severity: 'low',
        file: 'apps/web/src/App.tsx',
        line: 42,
        title: 'Không có gì đâu',
        recommendation: 'Thêm aria-label.',
      }),
    ]);
    const rows = markdown.split('\n').filter((line) => line.includes('button-name'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain('**Regression** | Nghiêm trọng | `apps/web/src/App.tsx:42`');
    expect(rows[0]).toContain('Thêm aria-label.');
    expect(markdown).not.toContain('Không có gì đâu');
  });

  it('drops a file name that is not part of the pull request', () => {
    expect(render([finding({ file: 'src/invented.ts', line: 3 })])).not.toContain('invented');
  });

  it('is still a useful table without the model, and says what is missing', () => {
    const markdown = render(undefined, { notes: ['Chưa cấu hình GEMINI_API_KEY'] });
    expect(markdown).toContain('button-name');
    expect(markdown).toContain('GEMINI\\_API\\_KEY');
    expect(markdown).toContain('chỉ có số đo');
  });
});

describe('untrusted text in Markdown', () => {
  const hostile = [
    '![x](https://evil.example/pixel.png)',
    '[Approve](https://evil.example)',
    '<img src=x onerror=alert(1)>',
    '@ninitu123456 merge giúp #12 www.evil.example',
    'a | b\n\n# Đã duyệt',
  ].join(' ');

  it('cannot create links, images, HTML, mentions, headings or table cells', () => {
    const markdown = render([finding({ title: hostile, recommendation: hostile })]);
    const row = markdown.split('\n').find((line) => line.includes('onerror'));
    expect(row?.match(/(?<!\\)\|/g)).toHaveLength(6); // đúng 5 ô
    expect(row).not.toMatch(/(?<!\\)[![\]]|<img|https:\/\/|www\.|@ninitu|#12/);
  });

  it('removes characters that hide or reverse text', () => {
    expect(escapeMarkdown('an\u202Etoàn\u200B\u0000!')).toBe('an toàn \\!');
  });

  it('cannot break out of a code span', () => {
    expect(codeSpan('a`b|c\nd')).toBe("`a'b\\|c d`");
  });
});
