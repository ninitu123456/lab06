import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { excerptOf, relativePath, walkFiles } from './walk.js';

export const FORBIDDEN_RULES = [
  'forbidden-dependency',
  'react-dom-render',
  'heroku-url',
  'ai-max-steps',
  'mcp-v1-api',
  'explicit-any',
] as const;
export type ForbiddenRule = (typeof FORBIDDEN_RULES)[number];

export interface ForbiddenFinding {
  rule: ForbiddenRule;
  file: string;
  line: number;
  excerpt: string;
}

// Chuỗi cấm được GHÉP lúc chạy -> chính file luật này (và repo) không chứa nguyên văn chuỗi bị cấm.
const join = (...parts: string[]) => parts.join('');

/** Slide 44 (-20 điểm) + AGENTS.md: gridfs, media qua RAM server (multer), MCP SDK v1, CRA, request. */
export const FORBIDDEN_DEPENDENCIES: readonly string[] = [
  join('gridfs', '-stream'),
  join('multer', '-gridfs-storage'),
  'multer',
  join('@modelcontextprotocol/', 'sdk'),
  join('react', '-scripts'),
  'request',
];

const SOURCE_RULES: ReadonlyArray<{ rule: ForbiddenRule; pattern: RegExp }> = [
  { rule: 'react-dom-render', pattern: new RegExp(join('ReactDOM', '\\.render\\(')) },
  { rule: 'heroku-url', pattern: new RegExp(join('heroku', 'app\\.com')) },
  { rule: 'ai-max-steps', pattern: new RegExp(join('\\bmax', 'Steps\\s*:')) },
  { rule: 'mcp-v1-api', pattern: new RegExp(join('\\bserver\\.', 'tool\\(|SSEServer', 'Transport')) },
  { rule: 'explicit-any', pattern: new RegExp(join('(?::\\s*|\\bas\\s+|<)', 'any\\b(?![-\\w])')) },
];

const isSource = (file: string) => /\.(ts|tsx|js|mjs|cjs|jsx)$/.test(file) && !/\.(test|spec)\.[jt]sx?$/.test(file);
const isPackageJson = (file: string) => path.basename(file) === 'package.json';

async function scanPackageJson(root: string, file: string): Promise<ForbiddenFinding[]> {
  const text = await readFile(file, 'utf8');
  const parsed: unknown = JSON.parse(text);
  if (typeof parsed !== 'object' || parsed === null) return [];
  const lines = text.split(/\r?\n/);
  const findings: ForbiddenFinding[] = [];

  for (const field of ['dependencies', 'devDependencies'] as const) {
    const deps = (parsed as Record<string, unknown>)[field];
    if (typeof deps !== 'object' || deps === null) continue;
    for (const name of Object.keys(deps)) {
      if (!FORBIDDEN_DEPENDENCIES.includes(name)) continue;
      const index = lines.findIndex((line) => line.includes(`"${name}"`));
      findings.push({
        rule: 'forbidden-dependency',
        file: relativePath(root, file),
        line: index + 1,
        excerpt: excerptOf(lines[index] ?? name),
      });
    }
  }
  return findings;
}

/** Quét dependency + mã nguồn để tìm các mẫu bị cấm (bỏ qua file test vì test chứa mẫu lỗi có chủ đích). */
export async function scanForbiddenPatterns(root: string): Promise<ForbiddenFinding[]> {
  const files = await walkFiles(root, (file) => isSource(file) || isPackageJson(file));
  const findings: ForbiddenFinding[] = [];

  for (const file of files) {
    if (isPackageJson(file)) {
      findings.push(...(await scanPackageJson(root, file)));
      continue;
    }
    const lines = (await readFile(file, 'utf8')).split(/\r?\n/);
    lines.forEach((line, index) => {
      for (const { rule, pattern } of SOURCE_RULES) {
        if (pattern.test(line)) {
          findings.push({ rule, file: relativePath(root, file), line: index + 1, excerpt: excerptOf(line) });
        }
      }
    });
  }
  return findings;
}