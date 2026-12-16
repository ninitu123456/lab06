import type { MeasuredIssue, Measurements } from './measurements.js';
import { codeSpan, escapeMarkdown } from './markdown.js';
import { SEVERITIES, type ModelReview, type Severity } from './schema.js';

/** Dấu ẩn để tìm lại đúng comment của bot ở lần chạy sau. */
export const COMMENT_MARKER = '<!-- mcp-pr-reviewer -->';

interface Row {
  kind: 'regression' | 'existing' | 'suggestion';
  severity: Severity;
  file?: string;
  line?: number;
  title: string;
  evidence?: string;
  recommendation: string;
}

export interface ReviewInput {
  headSha: string;
  /** File có trong PR: model nhắc tới file khác thì bỏ tên file đó đi. */
  changedPaths: string[];
  measurements: Measurements;
  issues: MeasuredIssue[];
  /** Không có khi bước Gemini bị bỏ qua hoặc lỗi; `notes` nói vì sao. */
  ai?: { model: string; review: ModelReview };
  notes: string[];
}

const KIND = { regression: '**Regression**', existing: 'Có từ trước', suggestion: 'Góp ý' };
const SEVERITY: Record<Severity, string> = { critical: 'Nghiêm trọng', high: 'Cao', medium: 'Trung bình', low: 'Thấp' };
const KIND_ORDER = Object.keys(KIND);

/** Loại và mức độ của vấn đề đo được giữ theo số đo; model chỉ bổ sung vị trí và cách sửa. */
function buildRows({ issues, ai, changedPaths }: ReviewInput): Row[] {
  const place = (file?: string | null, line?: number | null) =>
    file && changedPaths.includes(file) ? { file, ...(line ? { line } : {}) } : {};
  const findings = ai?.review.findings ?? [];

  const measured = issues.map((issue): Row => {
    const explained = findings.find((finding) => finding.measured_id === issue.id);
    const { kind, severity, title, evidence } = issue;
    const recommendation = explained?.recommendation ?? issue.recommendation;
    return { kind, severity, title, evidence, recommendation, ...place(explained?.file, explained?.line) };
  });
  const known = new Set(issues.map((issue) => issue.id));
  const fromDiff = findings
    .filter((finding) => !finding.measured_id || !known.has(finding.measured_id))
    .map(({ kind, severity, title, recommendation, file, line }): Row => ({ kind, severity, title, recommendation, ...place(file, line) }));

  return [...measured, ...fromDiff].toSorted(
    (a, b) =>
      KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity),
  );
}

const table = (head: string[], rows: string[][]) =>
  [head, head.map(() => '---'), ...rows].map((cells) => `| ${cells.join(' | ')} |`).join('\n');

function measurementTable({ head, base }: Measurements): string {
  const show = (value: number | null | undefined, unit = '') => (value === null || value === undefined ? '—' : `${value}${unit}`);
  const violations = (snapshot = head) => snapshot.audit.violations.reduce((sum, item) => sum + item.node_count, 0);
  const row = (name: string, before: string, after: string, good: string) => [name, before, after, good];
  return table(
    ['Số đo', 'Trước PR', 'Sau PR', 'Ngưỡng tốt'],
    [
      row('Phần tử vi phạm WCAG A/AA', show(base && violations(base)), show(violations(head)), '0'),
      row('LCP', show(base?.vitals.lcp_ms, ' ms'), show(head.vitals.lcp_ms, ' ms'), '≤ 2500 ms'),
      row('INP', show(base?.vitals.inp_ms, ' ms'), show(head.vitals.inp_ms, ' ms'), '≤ 200 ms'),
      row('CLS', show(base?.vitals.cls), show(head.vitals.cls), '≤ 0.1'),
    ],
  );
}

export function renderReview(input: ReviewInput): string {
  const rows = buildRows(input);
  const regressions = rows.filter((row) => row.kind === 'regression').length;
  const { measurements, ai, notes } = input;
  const verdict = regressions > 0 ? `${regressions} regression` : measurements.base ? 'không thấy regression' : 'chưa so sánh được với bản gốc';
  const { runs, cpu_slowdown: slowdown } = measurements.head.vitals;

  return [
    COMMENT_MARKER,
    `## Review tự động: ${verdict}`,
    ...(ai ? [escapeMarkdown(ai.review.summary)] : []),
    rows.length === 0
      ? 'Không có vấn đề nào được ghi nhận.'
      : table(
          ['Loại', 'Mức độ', 'File', 'Vấn đề', 'Đề xuất'],
          rows.map((row) => [
            KIND[row.kind],
            SEVERITY[row.severity],
            row.file ? codeSpan(row.line ? `${row.file}:${row.line}` : row.file) : '—',
            escapeMarkdown(row.title) + (row.evidence ? `<br>${escapeMarkdown(row.evidence)}` : ''),
            escapeMarkdown(row.recommendation),
          ]),
        ),
    measurementTable(measurements),
    ...notes.map((note) => `> ${escapeMarkdown(note)}`),
    `**Cần một maintainer xem và duyệt trước khi merge.** Bot chỉ đọc PR, không approve và không merge.`,
    `<sub>Commit ${codeSpan(input.headSha.slice(0, 7))} · ${runs} lần đo, CPU chậm ${slowdown} lần · ${
      ai ? `phân tích diff bằng ${codeSpan(ai.model)}` : 'chỉ có số đo, không có phân tích diff'
    }</sub>`,
  ].join('\n\n');
}
