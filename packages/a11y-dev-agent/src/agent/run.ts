import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { stdin, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';
import { google } from '@ai-sdk/google';
import type { ModelMessage, ToolApprovalResponse } from 'ai';
import { applyPatch } from '../lib/patch.js';
import { createA11yAgent, MAX_STEPS } from './agent.js';
import { collectApprovals, type PatchInput } from './approvals.js';
import { createLineAsker, isYes, print } from './cli.js';
import { loadAgentEnv } from './env.js';
import { connectA11yServer } from './mcpClient.js';
import { buildReport } from './report.js';
import { createSourceTools } from './sourceTools.js';
import { describeToolResult, extractToolResults } from './transcript.js';

const MAX_APPROVAL_ROUNDS = 5;
/** Mỗi vòng tối đa 5 phút: mạng hoặc Gemini treo thì báo lỗi rõ ràng thay vì đứng im mãi. */
const ROUND_TIMEOUT_MS = 5 * 60 * 1000;
const reportPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../reports/a11y-report.md');

const env = loadAgentEnv();
const server = await connectA11yServer(env.repoRootAbs);
const asker = createLineAsker(stdin, stdout);

try {
  const localTools = createSourceTools(env.repoRootAbs, env.SOURCE_DIR);
  const agent = createA11yAgent({ model: google(env.GEMINI_MODEL), mcpTools: server.tools, localTools });
  print(`[a11y-agent] model=${env.GEMINI_MODEL} target=${env.TARGET_URL} stepLimit=${MAX_STEPS}`);
  print(`[a11y-agent] tools: ${[...Object.keys(server.tools), ...Object.keys(localTools)].join(', ')}`);

  const messages: ModelMessage[] = [
    {
      role: 'user',
      content:
        `Secret scan directory: ${env.secretScanDir}. Frontend source directory: ${env.SOURCE_DIR}. Target URL: ${env.TARGET_URL}. ` +
        'All file paths you pass to tools are RELATIVE TO THE REPO ROOT. Run the full audit now.',
    },
  ];
  const patchInputs = new Map<string, PatchInput>();
  let totalSteps = 0;
  let rounds = 0;
  let finalText = '';

  for (let round = 1; round <= MAX_APPROVAL_ROUNDS; round++) {
    rounds = round;
    print(`[a11y-agent] round ${round}: đang chờ Gemini (tối đa ${ROUND_TIMEOUT_MS / 60_000} phút)…`);
    const result = await agent.generate({
      messages,
      abortSignal: AbortSignal.timeout(ROUND_TIMEOUT_MS),
      onStepEnd: (step) => {
        totalSteps += 1;
        const calls = step.toolCalls.map((call) => call.toolName);
        print(`[a11y-agent] step ${totalSteps}: ${calls.length > 0 ? calls.join(', ') : '(text)'}`);
      },
    });

    // responseMessages = TOÀN BỘ message của lần gọi này (mọi bước + tool đã duyệt).
    // result.response.messages chỉ có bước cuối -> mất lịch sử (AI_FAILURE_AUDIT #19 của Exercise 2.2).
    messages.push(...result.responseMessages);
    for (const toolResult of extractToolResults(result.responseMessages)) print(describeToolResult(toolResult));
    print(`[a11y-agent] round ${round}: ${result.steps.length} step(s), finish=${result.finishReason}`);
    finalText = result.text;

    const { patches, invalid } = collectApprovals(result.content);
    if (patches.length === 0 && invalid.length === 0) break;

    const responses: ToolApprovalResponse[] = invalid.map((item) => ({
      type: 'tool-approval-response',
      approvalId: item.approvalId,
      approved: false,
      reason: `Rejected automatically: ${item.problem}`,
    }));

    for (const patch of patches) {
      patchInputs.set(patch.toolCallId, patch.input);
      print(`\n--- propose_a11y_patch (${patch.approvalId}) ---`);
      print(`File : ${patch.input.file}`);
      print(`Lý do: ${patch.input.reason}`);

      // Xem trước bằng dry-run TẠI CHỖ (cùng sandbox + kiểm tra cú pháp với server), không ghi file.
      try {
        const preview = await applyPatch({ ...patch.input, dryRun: true }, env.repoRootAbs);
        print(preview.diff);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        print(`Patch không hợp lệ, tự động từ chối: ${message}`);
        responses.push({ type: 'tool-approval-response', approvalId: patch.approvalId, approved: false, reason: message });
        continue;
      }

      const approved = isYes(await asker.ask('Áp dụng patch này? (y/N) '));
      responses.push({
        type: 'tool-approval-response',
        approvalId: patch.approvalId,
        approved,
        ...(approved ? {} : { reason: 'The user rejected this patch.' }),
      });
    }
    messages.push({ role: 'tool', content: responses });

    if (round === MAX_APPROVAL_ROUNDS) print('[a11y-agent] Đạt giới hạn số vòng duyệt, dừng.');
  }

  const report = buildReport({
    generatedAt: new Date(),
    model: env.GEMINI_MODEL,
    targetUrl: env.TARGET_URL,
    rounds,
    steps: totalSteps,
    results: extractToolResults(messages),
    patchInputs,
    finalText,
  });
  await mkdir(path.dirname(reportPath), { recursive: true });
  await writeFile(reportPath, report, 'utf8');
  print(`\n${report}\n[a11y-agent] report saved to ${reportPath}`);
} finally {
  asker.close();
  await server.close();
}