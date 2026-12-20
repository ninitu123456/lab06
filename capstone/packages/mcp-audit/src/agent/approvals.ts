import { ApplyPatchInputSchema, type ApplyPatchInput } from './applyPatch.js';

export interface PendingPatchApproval {
  approvalId: string;
  input: ApplyPatchInput;
}

interface ApprovalRequestPart {
  type: 'tool-approval-request';
  approvalId: string;
  toolCall: { toolName: string; input: unknown };
}

const isApprovalRequest = (part: { type: string }): part is ApprovalRequestPart =>
  part.type === 'tool-approval-request' && 'approvalId' in part && 'toolCall' in part;

/** Lọc yêu cầu duyệt applyPatch từ kết quả agent; input được kiểm lại bằng Zod trước khi hiện cho người. */
export function collectApprovalRequests(content: ReadonlyArray<{ type: string }>): PendingPatchApproval[] {
  const pending: PendingPatchApproval[] = [];
  for (const part of content) {
    if (!isApprovalRequest(part) || part.toolCall.toolName !== 'applyPatch') continue;
    const input = ApplyPatchInputSchema.safeParse(part.toolCall.input);
    if (input.success) pending.push({ approvalId: part.approvalId, input: input.data });
  }
  return pending;
}