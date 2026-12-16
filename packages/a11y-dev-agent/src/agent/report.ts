import { z } from 'zod';
import { PATCH_TOOL } from './agent.js';
import type { PatchInput } from './approvals.js';
import type { ToolResultSummary } from './transcript.js';

const ScanSchema = z.object({
  dir: z.string(),
  filesScanned: z.number(),
  envFilesChecked: z.number(),
  findings: z.array(
    z.object({ file: z.string(), line: z.number(), kind: z.string(), excerpt: z.string(), note: z.string().optional() }),
  ),
});

const AuditSchema = z.object({
  url: z.string(),
  passed: z.boolean(),
  violations: z.array(
    z.object({
      id: z.string(),
      impact: z.string(),
      help: z.string(),
      wcag: z.array(z.string()),
      nodes: z.array(z.object({ target: z.string() })),
    }),
  ),
  unnamedControls: z.array(z.object({ role: z.string(), line: z.number() })),
});

const AppliedSchema = z.object({
  file: z.string(),
  applied: z.boolean(),
  reason: z.string(),
  diff: z.string(),
});

export interface ReportInput {
  generatedAt: Date;
  model: string;
  targetUrl: string;
  rounds: number;
  steps: number;
  results: ToolResultSummary[];
  /** toolCallId -> input của propose_a11y_patch (để báo cáo cả patch bị từ chối). */
  patchInputs: ReadonlyMap<string, PatchInput>;
  finalText: string;
}

/** Escape ký tự `|` để không vỡ bảng Markdown. */
const cell = (text: string) => text.replace(/\|/g, '\\|').replace(/\n/g, ' ');

function lastStructured<T>(results: ToolResultSummary[], toolName: string, schema: z.ZodType<T>): T | undefined {
  for (const result of [...results].reverse()) {
    if (result.toolName !== toolName || result.status !== 'ok') continue;
    const parsed = schema.safeParse(result.structured);
    if (parsed.success) return parsed.data;
  }
  return undefined;
}

export function buildReport(input: ReportInput): string {
  const lines: string[] = [
    '# Báo cáo QA — a11y-dev-agent (Homework 2)',
    '',
    `- Thời gian: ${input.generatedAt.toISOString()}`,
    `- Model: \`${input.model}\``,
    `- Trang kiểm tra: ${input.targetUrl}`,
    `- Số vòng duyệt: ${input.rounds} · Tổng số bước agent: ${input.steps} (giới hạn 15 bước mỗi vòng)`,
    '',
    '## 1. Secret (scan_env_secrets)',
  ];

  const scan = lastStructured(input.results, 'scan_env_secrets', ScanSchema);
  if (!scan) lines.push('', '_Agent không gọi scan_env_secrets._');
  else if (scan.findings.length === 0) lines.push('', `Sạch: ${scan.filesScanned} file trong \`${scan.dir}\`; ${scan.envFilesChecked === 0 ? 'không có file .env' : `${scan.envFilesChecked} file .env, tất cả đã được gitignore`}.`);
  else {
    lines.push('', `${scan.findings.length} phát hiện trong ${scan.filesScanned} file (\`${scan.dir}\`):`, '');
    lines.push('| File | Dòng | Loại | Trích (đã che) |', '|---|---|---|---|');
    for (const f of scan.findings) {
      const line = f.line > 0 ? f.line : 'cả file';
      const note = f.note ? ` ${cell(f.note)}` : '';
      lines.push(`| ${cell(f.file)} | ${line} | ${f.kind} | \`${cell(f.excerpt)}\`${note} |`);
    }
  }

  lines.push('', '## 2. WCAG 2.2 AA (audit_wcag_route)');
  const audit = lastStructured(input.results, 'audit_wcag_route', AuditSchema);
  if (!audit) lines.push('', '_Agent không gọi audit_wcag_route (hoặc trang chưa chạy)._');
  else if (audit.passed) lines.push('', `Đạt — ${audit.url} không có vi phạm A/AA và không có control thiếu tên.`);
  else {
    lines.push('', `Trang ${audit.url}:`, '');
    lines.push('| Rule | Mức | Tiêu chí | Mô tả | Phần tử |', '|---|---|---|---|---|');
    for (const v of audit.violations) {
      const targets = v.nodes.map((n) => n.target).join(', ');
      lines.push(`| ${v.id} | ${v.impact} | ${v.wcag.join(', ')} | ${cell(v.help)} | \`${cell(targets)}\` |`);
    }
    for (const c of audit.unnamedControls) {
      lines.push(`| unnamed-control | serious | 4.1.2 | ${c.role} không có accessible name | ARIA snapshot dòng ${c.line} |`);
    }
  }

  lines.push('', '## 3. Patch đề xuất (propose_a11y_patch — cần người duyệt)');
  const patchResults = input.results.filter((r) => r.toolName === PATCH_TOOL);
  if (patchResults.length === 0) lines.push('', '_Không có patch nào được đề xuất._');
  for (const result of patchResults) {
    const requested = input.patchInputs.get(result.toolCallId);
    const applied = AppliedSchema.safeParse(result.structured);
    const file = applied.success ? applied.data.file : (requested?.file ?? '(không rõ)');
    const reason = applied.success ? applied.data.reason : (requested?.reason ?? '');
    const status =
      result.status === 'denied'
        ? '⊘ Bị từ chối'
        : result.status === 'error'
          ? `✗ Lỗi: ${result.text ?? ''}`
          : applied.success && applied.data.applied
            ? '✓ Đã áp dụng'
            : '◌ Chỉ xem trước (dry run)';
    lines.push('', `### ${file}`, '', `- Trạng thái: ${status}`, `- Lý do: ${reason}`);
    if (applied.success) lines.push('', '```diff', applied.data.diff.trimEnd(), '```');
  }

  lines.push('', '## 4. Kết luận của agent', '', input.finalText.trim() || '_(trống)_', '');
  return lines.join('\n');
}