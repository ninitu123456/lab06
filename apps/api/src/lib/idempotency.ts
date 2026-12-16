import type { Response } from 'express';

/** Cho client và log biết đây là bản trả lại của lần đăng trước, không phải bài vừa tạo. */
export const REPLAY_HEADER = 'Idempotent-Replayed';

/** Request lặp (double-click, gửi lại sau timeout): trả đúng document đã lưu, không ghi DB, không phát Pusher. */
export function sendReplay(res: Response, existing: object): void {
  res.set(REPLAY_HEADER, 'true').status(200).json(existing);
}
