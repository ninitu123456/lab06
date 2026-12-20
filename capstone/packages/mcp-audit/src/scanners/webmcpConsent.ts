import { readFile } from 'node:fs/promises';

export const CONSENT_PROBLEMS = ['write-without-consent', 'missing-consequential-hint', 'read-only-tool-mutates'] as const;
export type ConsentProblem = (typeof CONSENT_PROBLEMS)[number];

export interface WebMcpToolInfo {
  name: string;
  readOnly: boolean;
  mutating: boolean;
  consequential: boolean;
  consentBeforeWrite: boolean;
}

export interface ConsentFinding {
  tool: string;
  problem: ConsentProblem;
}

export interface WebMcpConsentReport {
  tools: WebMcpToolInfo[];
  findings: ConsentFinding[];
}

/** Gọi phụ thuộc có tác dụng phụ (ký, tạo, sửa, xoá, upload). */
const MUTATING_CALL = /\bdeps\.(?:sign|create|update|delete|remove|upload)\w*\(/;
const CONSENT_CALL = /\bdeps\.confirm\(/;

/**
 * Đọc file tool WebMCP (mỗi tool là 1 khối defineTool({...})):
 * tool ghi phải gắn consequentialHint VÀ gọi deps.confirm(...) TRƯỚC lệnh ghi.
 */
export async function scanWebMcpConsent(file: string): Promise<WebMcpConsentReport> {
  const source = await readFile(file, 'utf8');
  const blocks = source.split('defineTool({').slice(1);
  if (blocks.length === 0) throw new Error(`No defineTool({...}) blocks found in ${file}`);

  const tools = blocks.map((block): WebMcpToolInfo => {
    const mutationIndex = block.search(MUTATING_CALL);
    const consentIndex = block.search(CONSENT_CALL);
    const mutating = mutationIndex >= 0;
    return {
      name: /name:\s*['"`]([^'"`]+)['"`]/.exec(block)?.[1] ?? '(unnamed)',
      readOnly: /readOnlyHint:\s*true/.test(block),
      mutating,
      consequential: /consequentialHint:\s*true/.test(block),
      consentBeforeWrite: mutating && consentIndex >= 0 && consentIndex < mutationIndex,
    };
  });

  const findings: ConsentFinding[] = [];
  for (const tool of tools) {
    if (!tool.mutating) continue;
    if (tool.readOnly) findings.push({ tool: tool.name, problem: 'read-only-tool-mutates' });
    if (!tool.consequential) findings.push({ tool: tool.name, problem: 'missing-consequential-hint' });
    if (!tool.consentBeforeWrite) findings.push({ tool: tool.name, problem: 'write-without-consent' });
  }
  return { tools, findings };
}