import { stdin, stdout } from 'node:process';
import { google } from '@ai-sdk/google';
import type { ModelMessage, ToolApprovalResponse } from 'ai';
import { collectApprovalRequests } from './agent/approvals.js';
import { connectAuditServer } from './agent/mcpClient.js';
import { buildQaPrompt, createQaAgent } from './agent/qaAgent.js';
import { createLineAsker } from './cli.js';
import { loadEnv } from './env.js';

const MAX_APPROVAL_ROUNDS = 5;

const env = loadEnv();
const mcp = await connectAuditServer();
const asker = createLineAsker(stdin, stdout);

try {
  console.log(`[pulse-qa] model=${env.GEMINI_MODEL} capstone=${env.capstoneRoot}`);
  console.log(`[pulse-qa] tools: ${Object.keys(mcp.tools).concat('applyPatch').join(', ')}`);

  const agent = createQaAgent({ model: google(env.GEMINI_MODEL), mcpTools: mcp.tools, patchRoot: env.patchRoot });
  const messages: ModelMessage[] = [{ role: 'user', content: buildQaPrompt(env.capstoneRoot) }];

  let stepNo = 0;
  for (let round = 1; round <= MAX_APPROVAL_ROUNDS; round += 1) {
    const result = await agent.generate({
      messages,
      onStepEnd: (step) => {
        stepNo += 1;
        const calls = step.toolCalls.map((call) => call.toolName);
        console.log(`[pulse-qa] step ${stepNo}: ${calls.length > 0 ? calls.join(', ') : '(text)'}`);
      },
    });
    // responseMessages = toàn bộ message của lần gọi (giữ kết quả tool đã duyệt giữa các vòng).
    messages.push(...result.responseMessages);
    console.log(`[pulse-qa] round ${round}: ${result.steps.length} step(s), finish=${result.finishReason}`);

    const requests = collectApprovalRequests(result.content);
    if (requests.length === 0) {
      console.log(`\n===== S3T PULSE QA REPORT =====\n${result.text}`);
      break;
    }

    // Human-in-the-loop: hiện patch đề xuất, chỉ ghi khi người dùng gõ "y".
    const responses: ToolApprovalResponse[] = [];
    for (const request of requests) {
      console.log(`\n--- applyPatch đề xuất (${request.approvalId}) ---`);
      console.log(`File  : ${request.input.file}`);
      console.log(`Lý do : ${request.input.reason}`);
      console.log(`- ${request.input.search}\n+ ${request.input.replace}`);
      const answer = (await asker.ask('Duyệt patch này? (y/N) ')).trim().toLowerCase();
      responses.push({ type: 'tool-approval-response', approvalId: request.approvalId, approved: answer === 'y' });
    }
    messages.push({ role: 'tool', content: responses });
    if (round === MAX_APPROVAL_ROUNDS) console.log('[pulse-qa] Đạt giới hạn số vòng duyệt, dừng.');
  }
} finally {
  asker.close();
  await mcp.close();
}