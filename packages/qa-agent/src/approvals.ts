import { ApplyPatchInputSchema, type ApplyPatchInput } from './tools/applyPatch.js';

export interface PendingPatchApproval {
  approvalId: string;
  input: ApplyPatchInput;
}

/** Lọc các yêu cầu duyệt applyPatch từ kết quả agent (đã validate input bằng Zod). */
export function collectApprovalRequests(content: ReadonlyArray<{ type: string }>): PendingPatchApproval[] {
  const pending: PendingPatchApproval[] = [];
  for (const part of content) {
    if (part.type !== 'tool-approval-request') continue;
    const { approvalId, toolCall } = part as unknown as {
      approvalId: string;
      toolCall: { toolName: string; input: unknown };
    };
    if (toolCall.toolName !== 'applyPatch') continue;
    const input = ApplyPatchInputSchema.safeParse(toolCall.input);
    if (input.success) pending.push({ approvalId, input: input.data });
  }
  return pending;
}