import path from 'node:path';
import { z } from 'zod';

const EnvSchema = z.object({
  // @ai-sdk/google tự đọc biến này; validate để báo lỗi sớm, rõ ràng.
  GOOGLE_GENERATIVE_AI_API_KEY: z.string().min(1),
  GEMINI_MODEL: z.string().min(1).default('gemini-3.5-flash'),
  TARGET_URL: z.url().default('http://localhost:5173/'),
  REPO_ROOT: z.string().min(1).default('../..'),
  SOURCE_DIR: z.string().min(1).default('apps/web/src'),
});

export type AgentEnv = z.infer<typeof EnvSchema> & {
  /** Repo root tuyệt đối — sandbox chung cho MCP server và tool cục bộ. */
  repoRootAbs: string;
  /** Thư mục package chứa SOURCE_DIR: file .env nằm ở đây, không nằm trong src. */
  secretScanDir: string;
};

export function loadAgentEnv(source: NodeJS.ProcessEnv = process.env): AgentEnv {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const missing = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(`Missing/invalid env vars in packages/a11y-dev-agent/.env: ${missing}`);
  }
  return {
    ...parsed.data,
    repoRootAbs: path.resolve(parsed.data.REPO_ROOT),
    secretScanDir: path.posix.dirname(parsed.data.SOURCE_DIR),
  };
}