import path from 'node:path';
import { isStepCount, ToolLoopAgent, type LanguageModel, type ToolSet } from 'ai';
import { createApplyPatchTool } from './applyPatch.js';

export const MAX_STEPS = 15;

export const QA_INSTRUCTIONS = [
  'You are the QA agent of the S3T Pulse capstone (React 19 web + Express 5 API).',
  '1. Call audit_forbidden_patterns on the apps directory, audit_api_guards on the API routes directory,',
  '   and audit_webmcp_consent on the WebMCP tools file. Use the exact absolute paths given by the user.',
  '2. Report every finding with file, line and the Slide 44 rule it breaks.',
  '3. Only for a clear, small fix, CALL applyPatch (do not just describe it). "file" is relative to the apps directory.',
  'Never touch .env files, secrets or package.json. Never claim a patch was applied unless the tool result says so.',
  'Answer in Vietnamese.',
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
    // Human-in-the-loop: tool ghi file phải được người duyệt từng lần.
    toolApproval: { applyPatch: 'user-approval' },
  });
}

/** Prompt mở đầu với đường dẫn tuyệt đối (model không phải đoán cwd). */
export function buildQaPrompt(capstoneRoot: string): string {
  const apps = path.join(capstoneRoot, 'apps');
  return [
    `Apps directory (absolute, also the applyPatch root): ${apps}`,
    `API routes directory: ${path.join(apps, 'api', 'src', 'routes')}`,
    `WebMCP tools file: ${path.join(apps, 'web', 'src', 'webmcp', 'tools.ts')}`,
    'Run the full capstone QA audit now.',
  ].join('\n');
}