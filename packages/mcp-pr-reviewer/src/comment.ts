/** Đăng file review lên PR. Chạy ở job riêng, là nơi duy nhất có token ghi comment. */
import { readFile } from 'node:fs/promises';
import { loadCommentConfig } from './config.js';
import { log } from './log.js';
import { publishStickyComment } from './reviewer/stickyComment.js';

const config = loadCommentConfig();
const { action, url } = await publishStickyComment(
  {
    apiUrl: config.GITHUB_API_URL,
    repository: config.GITHUB_REPOSITORY,
    token: config.GITHUB_TOKEN,
    pullNumber: config.PR_NUMBER,
  },
  await readFile(config.REVIEW_FILE, 'utf8'),
);
log(`comment ${action}: ${url}`);
