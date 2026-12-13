import path from 'node:path';
import { stdin, stdout } from 'node:process';
import { google } from '@ai-sdk/google';
import type { ModelMessage, ToolApprovalResponse } from 'ai';
import { collectApprovalRequests } from './approvals.js';
import { createLineAsker } from './cli.js';
import { describeToolResults } from './transcript.js';
import { loadEnv } from './env.js';
import { connectMcpServers } from './mcpClients.js';
import { createQaAgent } from './qaAgent.js';

const MAX_APPROVAL_ROUNDS = 5;

const env = loadEnv();
const mcp = await connectMcpServers({ devtools: env.ENABLE_DEVTOOLS_MCP });
const asker = createLineAsker(stdin, stdout);

try {
  console.log(`[qa-agent] model=${env.GEMINI_MODEL} target=${env.TARGET_URL}`);
  console.log(`[qa-agent] tools: ${Object.keys(mcp.tools).concat('applyPatch').join(', ')}`);

  const agent = createQaAgent({ model: google(env.GEMINI_MODEL), mcpTools: mcp.tools, patchRoot: env.patchRootAbs });
  const messages: ModelMessage[] = [
    {
      role: 'user',
      content:
        `Repository root (absolute): ${path.resolve('../..')}. Frontend src (absolute): ${env.patchRootAbs}. ` +
        `Target URL: ${env.TARGET_URL}. ` +
        'applyPatch "file" paths are RELATIVE TO THE FRONTEND SRC DIRECTORY (use the exact "file" value returned by audit_wcag_buttons for that directory). ' +
        'Run the full QA audit now.',
    },
  ];

  let stepNo = 0;
  for (let round = 1; round <= MAX_APPROVAL_ROUNDS; round++) {
    const result = await agent.generate({
      messages,
      // Bằng chứng: in mọi tool agent đã gọi ở từng bước.
      onStepEnd: (step) => {
        stepNo += 1;
        const calls = step.toolCalls.map((call) => call.toolName);
        console.log(`[qa-agent] step ${stepNo}: ${calls.length > 0 ? calls.join(', ') : '(text)'}`);
      },
    });
    // responseMessages = TOÀN BỘ message của lần gọi này: kết quả tool đã được duyệt + mọi bước.
    // (result.response.messages chỉ chứa bước CUỐI -> mất lịch sử, gây AI_MissingToolResultsError.)
    messages.push(...result.responseMessages);
    for (const line of describeToolResults(result.responseMessages)) console.log(line);
    console.log(`\n[qa-agent] round ${round}: ${result.steps.length} step(s), finish=${result.finishReason}`);

    const requests = collectApprovalRequests(result.content);
    if (requests.length === 0) {
      console.log(`\n===== QA REPORT =====\n${result.text}`);
      break;
    }

    // Human-in-the-loop: hiển thị diff đề xuất, chỉ ghi file khi người dùng gõ "y".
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

    if (round === MAX_APPROVAL_ROUNDS) console.log('[qa-agent] Đạt giới hạn số vòng duyệt, dừng.');
  }
} finally {
  asker.close();
  await mcp.close();
}
