import { readFile } from 'node:fs/promises';
import { excerptOf, relativePath, walkFiles } from './walk.js';

export const GUARD_PROBLEMS = ['missing-auth-guard', 'unvalidated-body'] as const;
export type GuardProblem = (typeof GUARD_PROBLEMS)[number];

export interface GuardFinding {
  file: string;
  line: number;
  method: string;
  path: string;
  problem: GuardProblem;
  excerpt: string;
}

export interface ApiGuardReport {
  routeCount: number;
  findings: GuardFinding[];
}

const MUTATING_ROUTE = /\b(?:router|app)\.(post|put|patch|delete)\(\s*(['"`])([^'"`]*)\2\s*,(.*)$/;
const GUARDED = /\b(?:authGuard|requireAuth)\b/;
/** req.body dùng trực tiếp, không nằm trong Schema.parse(...) / safeParse(...). */
const RAW_BODY = /(?<!parse\()\breq\.body\b/;

/**
 * Mọi route GHI của Express phải có Firebase Bearer guard và mọi req.body phải qua Zod.
 * (Slide 44: "unvalidated mutating writes" -> -20 điểm.)
 */
export async function scanApiGuards(dir: string): Promise<ApiGuardReport> {
  const files = await walkFiles(dir, (file) => /\.ts$/.test(file) && !/\.test\.ts$/.test(file));
  const findings: GuardFinding[] = [];
  let routeCount = 0;

  for (const file of files) {
    const lines = (await readFile(file, 'utf8')).split(/\r?\n/);
    lines.forEach((line, index) => {
      const match = MUTATING_ROUTE.exec(line);
      if (!match) return;
      routeCount += 1;
      const method = (match[1] ?? '').toUpperCase();
      const routePath = match[3] ?? '';
      const location = { file: relativePath(dir, file), method, path: routePath };

      if (!GUARDED.test(match[4] ?? '')) {
        findings.push({ ...location, line: index + 1, problem: 'missing-auth-guard', excerpt: excerptOf(line) });
      }

      // Thân handler: từ dòng route tới route kế tiếp / "return router".
      for (let next = index; next < lines.length; next += 1) {
        const body = lines[next] ?? '';
        if (next > index && (MUTATING_ROUTE.test(body) || /\brouter\.get\(|\breturn router\b/.test(body))) break;
        if (RAW_BODY.test(body)) {
          findings.push({ ...location, line: next + 1, problem: 'unvalidated-body', excerpt: excerptOf(body) });
        }
      }
    });
  }
  return { routeCount, findings };
}