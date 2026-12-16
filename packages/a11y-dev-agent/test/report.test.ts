import { describe, expect, it } from 'vitest';
import type { PatchInput } from '../src/agent/approvals.js';
import { buildReport } from '../src/agent/report.js';
import type { ToolResultSummary } from '../src/agent/transcript.js';

const results: ToolResultSummary[] = [
  {
    toolCallId: 'c1',
    toolName: 'scan_env_secrets',
    status: 'ok',
    structured: {
      dir: 'apps/web',
      filesScanned: 12,
      envFilesChecked: 1,
      findings: [
        { file: 'src/lib/cfg.ts', line: 3, kind: 'hardcoded-secret', excerpt: 'apiKey = abcd****' },
        { file: '.env', line: 0, kind: 'env-file-not-ignored', excerpt: '.env', note: 'Not inside a git repository' },
      ],
    },
  },
  {
    toolCallId: 'c2',
    toolName: 'audit_wcag_route',
    status: 'ok',
    structured: {
      url: 'http://localhost:5173/',
      passed: false,
      violations: [
        { id: 'button-name', impact: 'critical', help: 'Buttons must have discernible text', wcag: ['wcag2a', 'wcag412'], nodes: [{ target: '.like' }] },
      ],
      unnamedControls: [{ role: 'button', line: 7 }],
    },
  },
  {
    toolCallId: 'c3',
    toolName: 'propose_a11y_patch',
    status: 'ok',
    structured: {
      file: 'apps/web/src/Like.tsx',
      applied: true,
      reason: 'button-name',
      diff: '--- a/apps/web/src/Like.tsx\n+++ b/apps/web/src/Like.tsx\n-<div>\n+<button>\n',
    },
  },
  { toolCallId: 'c4', toolName: 'propose_a11y_patch', status: 'denied', text: 'The user rejected this patch.' },
];

const patchInputs = new Map<string, PatchInput>([
  ['c4', { file: 'apps/web/src/Share.tsx', search: '<div>', replace: '<button>', reason: 'link-name' }],
]);

describe('buildReport', () => {
  const report = buildReport({
    generatedAt: new Date('2026-12-16T08:00:00.000Z'),
    model: 'gemini-3.5-flash',
    targetUrl: 'http://localhost:5173/',
    rounds: 2,
    steps: 9,
    results,
    patchInputs,
    finalText: 'Đã sửa 1 lỗi, 1 patch bị từ chối.',
  });

  it('has a header with model, URL and step budget', () => {
    expect(report).toContain('# Báo cáo QA — a11y-dev-agent (Homework 2)');
    expect(report).toContain('`gemini-3.5-flash`');
    expect(report).toContain('Tổng số bước agent: 9');
  });

  it('lists masked secrets and WCAG violations in tables', () => {
    expect(report).toContain('| src/lib/cfg.ts | 3 | hardcoded-secret | `apiKey = abcd****` |');
    expect(report).toContain('| .env | cả file | env-file-not-ignored | `.env` Not inside a git repository |');
    expect(report).toContain('| button-name | critical | wcag2a, wcag412 | Buttons must have discernible text | `.like` |');
    expect(report).toContain('ARIA snapshot dòng 7');
  });

  it('shows applied patches with their diff and rejected patches with the requested file', () => {
    expect(report).toContain('### apps/web/src/Like.tsx');
    expect(report).toContain('✓ Đã áp dụng');
    expect(report).toContain('```diff');
    expect(report).toContain('### apps/web/src/Share.tsx');
    expect(report).toContain('⊘ Bị từ chối');
  });

  it('ends with the agent conclusion', () => {
    expect(report.trimEnd().endsWith('Đã sửa 1 lỗi, 1 patch bị từ chối.')).toBe(true);
  });

  it('says so when a tool was never called', () => {
    const empty = buildReport({
      generatedAt: new Date(),
      model: 'm',
      targetUrl: 'u',
      rounds: 1,
      steps: 1,
      results: [],
      patchInputs: new Map(),
      finalText: '',
    });
    expect(empty).toContain('_Agent không gọi scan_env_secrets._');
    expect(empty).toContain('_Không có patch nào được đề xuất._');
  });
});