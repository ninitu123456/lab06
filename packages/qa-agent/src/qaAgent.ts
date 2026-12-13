import { isStepCount, ToolLoopAgent, type LanguageModel, type ToolSet } from 'ai';
import { createApplyPatchTool } from './tools/applyPatch.js';

export const MAX_STEPS = 15;

export const QA_INSTRUCTIONS = [
  'You are a QA agent for a React 19 web app.',
  '1. Call check_env_leaks on the repository root and audit_wcag_buttons on the frontend src directory.',
  '2. Open the target URL with browser_navigate, then call browser_snapshot to read the accessibility tree.',
  '3. Report every WCAG 2.2 AA or secret-leak finding with file and line.',
  '4. For each fixable accessibility finding, CALL the applyPatch tool (do not just describe the patch in text).',
  '   search/replace must contain the WHOLE JSX element (opening AND closing tag) so the file stays valid.',
  '   applyPatch "file" is RELATIVE to the frontend src directory: reuse the exact "file" value from audit_wcag_buttons.',
  'Never patch secrets or .env files. Never apply patches without approval. Answer in Vietnamese.',
].join('\n');

export interface QaAgentOptions {
  model: LanguageModel;
  mcpTools: ToolSet;
  patchRoot: string;
  maxSteps?: number;
}

export function createQaAgent({ model, mcpTools, patchRoot, maxSteps = MAX_STEPS }: QaAgentOptions) {
  return new ToolLoopAgent({
    model,
    instructions: QA_INSTRUCTIONS,
    tools: { ...mcpTools, applyPatch: createApplyPatchTool(patchRoot) },
    // Giới hạn cứng: tối đa 15 bước -> không có vòng lặp chạy mãi đốt token.
    stopWhen: isStepCount(maxSteps),
    // Human-in-the-loop: tool ghi file phải được người duyệt.
    toolApproval: { applyPatch: 'user-approval' },
  });
}
