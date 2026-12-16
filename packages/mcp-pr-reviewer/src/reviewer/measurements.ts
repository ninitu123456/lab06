import type { z } from 'zod/v4';
import { PreviewAuditSchema, type PreviewAudit } from '../lib/previewAudit.js';
import { WebVitalsSchema, type WebVitals } from '../lib/webVitals.js';
import { AUDIT_PREVIEW_A11Y } from '../tools/auditPreviewA11y.js';
import { MEASURE_WEB_VITALS } from '../tools/measureWebVitals.js';
import type { Severity } from './schema.js';
import type { Toolbox } from './toolbox.js';

export interface Snapshot {
  audit: PreviewAudit;
  vitals: WebVitals;
}

export interface Measurements {
  head: Snapshot;
  /** Không có khi không dựng được bản gốc: khi đó không kết luận được lỗi nào là mới. */
  base?: Snapshot;
}

/** Vấn đề tìm ra bằng công cụ, không phải bằng suy đoán của model. */
export interface MeasuredIssue {
  id: string;
  kind: 'regression' | 'existing';
  severity: Severity;
  title: string;
  evidence: string;
  recommendation: string;
}

async function read<T>(toolbox: Toolbox, tool: string, url: string, schema: z.ZodType<T>): Promise<T> {
  const outcome = await toolbox.call(tool, { url });
  if (outcome.isError) throw new Error(outcome.text);
  return schema.parse(outcome.structured);
}

export async function takeSnapshot(toolbox: Toolbox, url: string): Promise<Snapshot> {
  const audit = await read(toolbox, AUDIT_PREVIEW_A11Y, url, PreviewAuditSchema);
  return { audit, vitals: await read(toolbox, MEASURE_WEB_VITALS, url, WebVitalsSchema) };
}

/** axe ghi tiêu chí 4.1.2 là "wcag412". */
const criterion = (tag: string) => tag.replace(/^wcag(\d)(\d)(\d+)$/, '$1.$2.$3');

const IMPACT: Record<string, Severity> = { critical: 'critical', serious: 'high', moderate: 'medium', minor: 'low' };

function accessibilityIssues({ head, base }: Measurements): MeasuredIssue[] {
  return head.audit.violations.map((violation): MeasuredIssue => {
    const before = base?.audit.violations.find((item) => item.rule === violation.rule)?.node_count ?? 0;
    return {
      id: `a11y:${violation.rule}`,
      kind: base && violation.node_count > before ? 'regression' : 'existing',
      severity: IMPACT[violation.impact] ?? 'medium',
      title: `${violation.help} (axe: ${violation.rule})`,
      evidence: `${base ? `${before} → ` : ''}${violation.node_count} phần tử, ví dụ ${violation.nodes[0]?.target ?? 'không rõ'}`,
      recommendation: `Sửa theo tiêu chí WCAG ${violation.wcag.map(criterion).join(', ') || '2.2 AA'}.`,
    };
  });
}

const VITALS = [
  { key: 'lcp_ms', name: 'LCP', unit: ' ms', good: 2_500, minChange: 300, advice: 'Giảm tài nguyên tải trước phần tử lớn nhất.' },
  { key: 'inp_ms', name: 'INP', unit: ' ms', good: 200, minChange: 50, advice: 'Chia nhỏ hoặc hoãn việc nặng trong event handler.' },
  { key: 'cls', name: 'CLS', unit: '', good: 0.1, minChange: 0.05, advice: 'Giữ chỗ trước cho nội dung xuất hiện muộn.' },
] as const;
/** Máy CI dao động: phải xấu đi ít nhất 25% VÀ vượt ngưỡng tuyệt đối mới tính là thay đổi thật. */
const MIN_RATIO = 1.25;

function performanceIssues({ head, base }: Measurements): MeasuredIssue[] {
  return VITALS.flatMap(({ key, name, unit, good, minChange, advice }): MeasuredIssue[] => {
    const now = head.vitals[key];
    if (now === null) return [];
    const before = base?.vitals[key] ?? null;
    const worse = before !== null && now - before >= minChange && now >= before * MIN_RATIO;
    const slow = now > good;
    if (!worse && !slow) return [];
    return [
      {
        id: `vitals:${name.toLowerCase()}`,
        kind: worse ? 'regression' : 'existing',
        severity: slow ? 'high' : 'medium',
        title: slow ? `${name} vượt ngưỡng tốt (${good}${unit})` : `${name} chậm đi so với bản gốc`,
        evidence: `${before === null ? '' : `${before}${unit} → `}${now}${unit}`,
        recommendation: advice,
      },
    ];
  });
}

export function findMeasuredIssues(measurements: Measurements): MeasuredIssue[] {
  return [...accessibilityIssues(measurements), ...performanceIssues(measurements)];
}
