import { z } from 'zod/v4';

/** Origin là scheme + host + port. "http://a/b" hay "*" là cấu hình sai, không phải danh sách rộng hơn. */
const isHttpOrigin = (value: string) =>
  URL.canParse(value) && /^https?:$/.test(new URL(value).protocol) && new URL(value).origin === value;

const originList = (fallback: string) =>
  z
    .string()
    .default(fallback)
    .transform((value) => value.split(',').map((item) => item.trim()).filter(Boolean))
    .pipe(z.array(z.string().refine(isHttpOrigin, 'must be a bare http(s) origin')).min(1));

const ServerEnvSchema = z.object({
  MCP_PORT: z.coerce.number().int().min(0).max(65_535).default(3335),
  /** Trang hoặc client nào được gọi /mcp. */
  MCP_ALLOWED_ORIGINS: originList('http://127.0.0.1:3335'),
  /** Các bản preview mà tool trình duyệt được mở. */
  PREVIEW_ORIGINS: originList('http://127.0.0.1:4173,http://127.0.0.1:4174'),
  /** Repo cố định: người gọi tool không chọn được repo khác. */
  GITHUB_REPOSITORY: z.string().regex(/^[\w.-]+\/[\w.-]+$/, 'must look like owner/name'),
  /** Chỉ cần quyền đọc. Repo public thì có thể bỏ trống. */
  GITHUB_TOKEN: z.string().optional().transform((value) => value || undefined),
  GITHUB_API_URL: z.url().default('https://api.github.com'),
});

const optional = z.string().optional().transform((value) => value || undefined);

const ReviewEnvSchema = z.object({
  MCP_URL: z.url().default('http://127.0.0.1:3335/mcp'),
  MCP_ORIGIN: z.string().refine(isHttpOrigin, 'must be a bare http(s) origin').default('http://127.0.0.1:3335'),
  PR_NUMBER: z.coerce.number().int().positive(),
  HEAD_PREVIEW_URL: z.url().default('http://127.0.0.1:4173/'),
  /** Bản preview của nhánh gốc, để biết lỗi nào là mới. Bỏ trống nếu không có. */
  BASE_PREVIEW_URL: optional.pipe(z.url().optional()),
  /** Bỏ trống thì review chỉ có số đo. */
  GEMINI_API_KEY: optional,
  GEMINI_MODEL: optional.transform((value) => value ?? 'gemini-3.8-flash'),
  REVIEW_FILE: z.string().min(1).default('review.md'),
});

const CommentEnvSchema = ServerEnvSchema.pick({ GITHUB_REPOSITORY: true, GITHUB_API_URL: true }).extend({
  ...ReviewEnvSchema.pick({ PR_NUMBER: true, REVIEW_FILE: true }).shape,
  GITHUB_TOKEN: z.string().min(1),
});

export type ServerConfig = z.infer<typeof ServerEnvSchema>;

export const loadServerConfig = (source: NodeJS.ProcessEnv = process.env) => load(ServerEnvSchema, source);
export const loadReviewConfig = (source: NodeJS.ProcessEnv = process.env) => load(ReviewEnvSchema, source);
export const loadCommentConfig = (source: NodeJS.ProcessEnv = process.env) => load(CommentEnvSchema, source);

/** Báo TÊN biến sai, không bao giờ in giá trị. */
function load<T>(schema: z.ZodType<T>, source: NodeJS.ProcessEnv): T {
  const parsed = schema.safeParse(source);
  if (parsed.success) return parsed.data;
  const problems = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  throw new Error(`Invalid configuration: ${problems.join('; ')}`);
}
