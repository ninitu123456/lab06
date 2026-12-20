import type { z } from 'zod';
import { ApiErrorBodySchema } from '../types/contracts';

export class ApiError extends Error {
  // erasableSyntaxOnly: không dùng parameter property (`constructor(readonly status)`) vì nó sinh code JS.
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export interface FetchJsonOptions {
  signal?: AbortSignal;
  init?: RequestInit;
}

/**
 * fetch + kiểm tra res.ok + parse Zod (Slide 29 #5: không bao giờ tin `json()` khi chưa kiểm tra ok/status).
 * - HTTP lỗi -> ApiError(status) với thông điệp từ body { error } nếu có
 * - Body sai schema -> ApiError(502) (server trả hợp đồng sai)
 * - Huỷ (AbortError) -> ném lại nguyên vẹn để hook bỏ qua
 */
export async function fetchJson<T>(url: string, schema: z.ZodType<T>, options: FetchJsonOptions = {}): Promise<T> {
  const res = await fetch(url, {
    ...options.init,
    signal: options.signal,
    headers: { Accept: 'application/json', ...options.init?.headers },
  });

  const body: unknown = await res.json().catch(() => null);

  if (!res.ok) {
    const parsedError = ApiErrorBodySchema.safeParse(body);
    throw new ApiError(parsedError.success ? parsedError.data.error : `HTTP ${res.status}`, res.status);
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ApiError(`Invalid response from ${url}: ${parsed.error.issues[0]?.message ?? 'schema mismatch'}`, 502);
  }
  return parsed.data;
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}