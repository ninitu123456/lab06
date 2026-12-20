import path from 'node:path';
import { z } from 'zod';

const EnvSchema = z.object({
  GOOGLE_GENERATIVE_AI_API_KEY: z.string().min(1),
  GEMINI_MODEL: z.string().min(1).default('gemini-3.5-flash'),
  CAPSTONE_ROOT: z.string().min(1).default('../..'),
});

export interface AgentEnv {
  GEMINI_MODEL: string;
  capstoneRoot: string;
  /** Thư mục DUY NHẤT agent được đề xuất sửa (qua applyPatch + duyệt tay). */
  patchRoot: string;
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AgentEnv {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(`Missing/invalid env vars in capstone/packages/mcp-audit/.env: ${fields}`);
  }
  const capstoneRoot = path.resolve(parsed.data.CAPSTONE_ROOT);
  return { GEMINI_MODEL: parsed.data.GEMINI_MODEL, capstoneRoot, patchRoot: path.join(capstoneRoot, 'apps') };
}