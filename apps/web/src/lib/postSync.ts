import { UploadError } from './mediaUpload';
import type { OutboxEntry } from '../types/outbox';

/** Số lần app tự gửi khi mạng chập chờn; hết lượt thì chuyển `failed` và hỏi người dùng. */
export const MAX_AUTO_ATTEMPTS = 5;
const BACKOFF_BASE_MS = 2_000;
const BACKOFF_MAX_MS = 60_000;

/** Giãn cách trước lần tự gửi tiếp theo: 2s, 4s, 8s… không quá 60s. */
export function backoffMs(attempts: number): number {
  return Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** Math.max(0, attempts - 1));
}

export interface SyncFailure {
  kind: UploadError['kind'];
  message: string;
}

export type SyncEvent =
  | { type: 'start' }
  | { type: 'uploaded'; mediaUrl: string }
  | { type: 'error'; failure: SyncFailure }
  | { type: 'retry' };

/**
 * Máy trạng thái của một bài trong hàng đợi (hàm thuần).
 *
 *   pending ──start──▶ syncing ──(gửi xong)──▶ xoá khỏi hàng đợi
 *      ▲                  │
 *      ├──lỗi mạng, ngắt──┤
 *      └──retry── failed ◀┘ timeout, HTTP lỗi, hoặc hết lượt tự gửi
 *
 * Sự kiện không hợp lệ ở trạng thái hiện tại trả về đúng entry cũ, nên gọi lặp là vô hại.
 */
export function transition(entry: OutboxEntry, event: SyncEvent): OutboxEntry {
  switch (event.type) {
    case 'start':
      if (entry.status !== 'pending') return entry;
      return { ...entry, status: 'syncing', attempts: entry.attempts + 1, lastError: undefined };
    case 'uploaded':
      return entry.status === 'syncing' ? { ...entry, mediaUrl: event.mediaUrl } : entry;
    case 'error': {
      if (entry.status !== 'syncing') return entry;
      // `aborted` tới được đây chỉ khi app dừng giữa chừng (đăng xuất): người dùng huỷ thì bài đã bị gỡ rồi.
      const retryLater =
        event.failure.kind === 'aborted' ||
        (event.failure.kind === 'network' && entry.attempts < MAX_AUTO_ATTEMPTS);
      return { ...entry, status: retryLater ? 'pending' : 'failed', lastError: event.failure.message };
    }
    case 'retry':
      if (entry.status !== 'failed') return entry;
      return { ...entry, status: 'pending', attempts: 0, lastError: undefined };
  }
}

/** Đưa mọi lỗi của pipeline về một dạng. `fetch` báo mất mạng bằng TypeError, không có mã HTTP. */
export function toSyncFailure(error: unknown): SyncFailure {
  if (error instanceof UploadError) return { kind: error.kind, message: error.message };
  if (error instanceof TypeError) return { kind: 'network', message: 'Mất kết nối mạng' };
  return { kind: 'invalid', message: error instanceof Error ? error.message : 'Đăng bài thất bại' };
}
