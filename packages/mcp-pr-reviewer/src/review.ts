/** Chạy review một PR rồi ghi Markdown ra file. Không đăng gì lên GitHub: đó là việc của src/comment.ts. */
import { writeFile } from 'node:fs/promises';
import { loadReviewConfig } from './config.js';
import { log } from './log.js';
import { runReview } from './reviewer/run.js';
import { connectToolbox } from './reviewer/toolbox.js';

const config = loadReviewConfig();
const toolbox = await connectToolbox({ url: config.MCP_URL, origin: config.MCP_ORIGIN });
try {
  const markdown = await runReview({
    toolbox,
    pullNumber: config.PR_NUMBER,
    headUrl: config.HEAD_PREVIEW_URL,
    baseUrl: config.BASE_PREVIEW_URL,
    gemini: config.GEMINI_API_KEY ? { apiKey: config.GEMINI_API_KEY, model: config.GEMINI_MODEL } : undefined,
  });
  await writeFile(config.REVIEW_FILE, markdown, 'utf8');
  log(`review written to ${config.REVIEW_FILE}`);
} finally {
  await toolbox.close();
}
