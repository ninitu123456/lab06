import path from 'node:path';
import { z } from 'zod';

const EnvSchema = z.object({
  // @ai-sdk/google tự đọc biến này; validate để báo lỗi sớm, rõ ràng.
  GOOGLE_GENERATIVE_AI_API_KEY: z.string().min(1),
  GEMINI_MODEL: z.string().min(1).default('gemini-3.5-flash'),
  TARGET_URL: z.url().default('http://localhost:5173'),
  // Thư mục DUY NHẤT agent được phép sửa (qua applyPatch + duyệt tay).
  PATCH_ROOT: z.string().min(1).default('../../apps/web/src'),
  ENABLE_DEVTOOLS_MCP: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

export type AgentEnv = z.infer<typeof EnvSchema> & { patchRootAbs: string };

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AgentEnv {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const missing = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(`Missing/invalid env vars in packages/qa-agent/.env: ${missing}`);
  }
  return { ...parsed.data, patchRootAbs: path.resolve(parsed.data.PATCH_ROOT) };
}