import { z } from 'zod/v4';

const PAGE_SIZE = 100;
const MAX_PAGES = 3;
const TIMEOUT_MS = 15_000;

const PullSchema = z.object({
  number: z.number().int(),
  title: z.string(),
  changed_files: z.number().int(),
  head: z.object({ sha: z.string() }),
  base: z.object({ sha: z.string(), ref: z.string() }),
});

const FileSchema = z.object({
  filename: z.string(),
  status: z.string(),
  additions: z.number().int(),
  deletions: z.number().int(),
  /** GitHub bỏ trường này với file nhị phân và file đổi quá nhiều. */
  patch: z.string().optional(),
});

export type PullRequest = z.infer<typeof PullSchema>;
export type ChangedFile = z.infer<typeof FileSchema>;

/** Chỉ có thao tác đọc. Không thêm hàm ghi vào đây: comment do một job khác, với token khác, đảm nhận. */
export interface GitHubReader {
  getPullRequest: (pullNumber: number) => Promise<PullRequest>;
  /** Tối đa 300 file đầu tiên. */
  listChangedFiles: (pullNumber: number) => Promise<ChangedFile[]>;
}

export interface GitHubOptions {
  apiUrl: string;
  repository: string;
  token?: string;
}

export function createGitHubReader({ apiUrl, repository, token }: GitHubOptions): GitHubReader {
  const get = async <T>(path: string, schema: z.ZodType<T>): Promise<T> => {
    const res = await fetch(`${apiUrl}/repos/${repository}${path}`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'mcp-pr-reviewer',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`GitHub answered HTTP ${res.status} for ${path}`);
    const parsed = schema.safeParse(await res.json());
    if (!parsed.success) throw new Error(`GitHub sent an unexpected answer for ${path}`);
    return parsed.data;
  };

  return {
    getPullRequest: (pullNumber) => get(`/pulls/${pullNumber}`, PullSchema),
    async listChangedFiles(pullNumber) {
      const files: ChangedFile[] = [];
      for (let page = 1; page <= MAX_PAGES; page += 1) {
        const batch = await get(`/pulls/${pullNumber}/files?per_page=${PAGE_SIZE}&page=${page}`, z.array(FileSchema));
        files.push(...batch);
        if (batch.length < PAGE_SIZE) break;
      }
      return files;
    },
  };
}
