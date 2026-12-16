import { z } from 'zod';
import { PATCH_TOOL } from './agent.js';

export const PatchInputSchema = z.object({
  file: z.string().min(1),
  search: z.string().min(1),
  replace: z.string(),
  reason: z.string().min(1),
  dryRun: z.boolean().optional(),
});
export type PatchInput = z.infer<typeof PatchInputSchema>;

export interface PendingPatch {
  approvalId: string;
  toolCallId: string;
  input: PatchInput;
}

export interface InvalidApproval {
  approvalId: string;
  toolName: string;
  problem: string;
}

/**
 * Lọc các yêu cầu duyệt từ result.content của agent.
 * Input do LLM sinh -> validate bằng Zod trước khi cho người xem / chạy dry-run.
 */
export function collectApprovals(content: ReadonlyArray<{ type: string }>): {
  patches: PendingPatch[];
  invalid: InvalidApproval[];
} {
  const patches: PendingPatch[] = [];
  const invalid: InvalidApproval[] = [];

  for (const part of content) {
    if (part.type !== 'tool-approval-request') continue;
    const { approvalId, toolCall } = part as unknown as {
      approvalId: string;
      toolCall: { toolCallId: string; toolName: string; input: unknown };
    };

    if (toolCall.toolName !== PATCH_TOOL) {
      invalid.push({ approvalId, toolName: toolCall.toolName, problem: 'unexpected tool asked for approval' });
      continue;
    }
    const parsed = PatchInputSchema.safeParse(toolCall.input);
    if (parsed.success) {
      patches.push({ approvalId, toolCallId: toolCall.toolCallId, input: parsed.data });
    } else {
      invalid.push({ approvalId, toolName: toolCall.toolName, problem: parsed.error.issues[0]?.message ?? 'invalid input' });
    }
  }
  return { patches, invalid };
}