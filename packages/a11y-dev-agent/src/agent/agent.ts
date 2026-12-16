import { isStepCount, ToolLoopAgent, type LanguageModel, type ToolSet } from 'ai';

export const MAX_STEPS = 15;
/** Tool MUTATING duy nhất — luôn phải được người dùng duyệt. */
export const PATCH_TOOL = 'propose_a11y_patch';

export const A11Y_INSTRUCTIONS = [
  'You are an accessibility & security QA agent for a React 19 web app.',
  '1. Call scan_env_secrets on the secret scan directory and report every leak (file:line, kind). Never try to fix secrets.',
  '2. Call audit_wcag_route on the target URL. Report every axe violation and unnamed control with its WCAG criterion.',
  '3. For each fixable violation: use search_source with a distinctive text from the violation HTML (class, aria-label, text),',
  '   then read_source_file to copy the EXACT current JSX element.',
  '4. CALL propose_a11y_patch (do not just describe the fix). `search` must be the WHOLE current element copied verbatim',
  '   (opening and closing tag) and must occur once in the file; `replace` is the accessible version;',
  '   `reason` names the axe rule. Prefer native elements (<button>, <a href>, <label>) over ARIA.',
  '5. Never touch .env files, tests or config. If a patch is refused, read the file again and retry once.',
  'Finish with a short report in Vietnamese: secrets, WCAG violations, patches applied or rejected.',
].join('\n');

export interface A11yAgentOptions {
  model: LanguageModel;
  /** Tool từ MCP server (scan_env_secrets, audit_wcag_route, propose_a11y_patch). */
  mcpTools: ToolSet;
  /** Tool cục bộ chỉ đọc (search_source, read_source_file). */
  localTools?: ToolSet;
  stepLimit?: number;
}

export function createA11yAgent({ model, mcpTools, localTools = {}, stepLimit = MAX_STEPS }: A11yAgentOptions) {
  return new ToolLoopAgent({
    model,
    instructions: A11Y_INSTRUCTIONS,
    tools: { ...mcpTools, ...localTools },
    // Giới hạn cứng: tối đa 15 bước -> không có vòng lặp chạy mãi đốt quota Gemini.
    stopWhen: isStepCount(stepLimit),
    // Human-in-the-loop: tool ghi file KHÔNG BAO GIỜ tự chạy.
    toolApproval: { [PATCH_TOOL]: 'user-approval' },
  });
}