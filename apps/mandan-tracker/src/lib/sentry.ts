import * as Sentry from '@sentry/react';
import { z } from 'zod';

const SentryEnvSchema = z.object({
  VITE_SENTRY_DSN: z.union([z.url(), z.literal('')]).optional(),
  VITE_SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1).default(0.2),
  VITE_SENTRY_RELEASE: z.string().min(1).optional(),
  MODE: z.string().default('production'),
});

export type SentryOptions = Parameters<typeof Sentry.init>[0];

/**
 * Sentry SDK v11: `sendDefaultPii` đã bị bỏ, thay bằng `dataCollection`.
 * Mặc định v11 THU THẬP (userInfo/cookies/headers/query = true) -> phải tắt tường minh.
 * App tĩnh, không đăng nhập: không cần bất kỳ dữ liệu cá nhân nào để debug.
 */
export const PRIVACY_DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  urlQueryParams: false,
  httpBodies: [],
} satisfies NonNullable<SentryOptions>['dataCollection'];

/**
 * Hàm thuần: env -> options cho Sentry.init, hoặc null nếu không có DSN (tắt hẳn Sentry).
 * Env sai (ví dụ DSN dán kèm dấu ngoặc kép, sample rate = 5) -> ném lỗi rõ ràng.
 */
export function buildSentryOptions(source: Record<string, unknown>): SentryOptions | null {
  const parsed = SentryEnvSchema.safeParse(source);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(`Invalid Sentry env ${issue?.path.join('.') ?? ''}: ${issue?.message ?? ''}`);
  }
  const env = parsed.data;
  if (!env.VITE_SENTRY_DSN) return null;

  return {
    dsn: env.VITE_SENTRY_DSN,
    environment: env.MODE,
    release: env.VITE_SENTRY_RELEASE,
    // RUM: trace tải trang + Web Vitals (LCP, CLS, INP) của người dùng thật.
    integrations: [Sentry.browserTracingIntegration()],
    tracesSampleRate: env.VITE_SENTRY_TRACES_SAMPLE_RATE,
    // Không gửi thông tin user, cookie, header, query param, body.
    dataCollection: PRIVACY_DATA_COLLECTION,
  };
}

/**
 * Gọi 1 lần trước khi render. Trả về true nếu Sentry đã bật.
 * FAIL-SAFE: cấu hình giám sát sai chỉ được TẮT giám sát, không bao giờ được làm trắng trang
 * (sự cố production: VITE_SENTRY_DSN lưu sai trên Vercel -> ném lỗi trước createRoot).
 */
export function initSentry(source: Record<string, unknown> = import.meta.env): boolean {
  try {
    const options = buildSentryOptions(source);
    if (!options) return false;
    Sentry.init(options);
    return true;
  } catch (error) {
    console.error('[sentry] disabled because of invalid configuration:', error instanceof Error ? error.message : error);
    return false;
  }
}