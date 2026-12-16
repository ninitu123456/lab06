import { UploadError } from './mediaUpload';

/**
 * Chạy `task` với hạn giờ. Hết giờ hoặc `parent` bị huỷ thì promise kết thúc NGAY bằng lý do của signal,
 * kể cả khi task không nghe AbortSignal (ví dụ getIdToken của Firebase): UI không bị treo vô hạn.
 */
export async function withTimeout<T>(
  ms: number,
  step: string,
  parent: AbortSignal,
  task: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  parent.throwIfAborted();
  const controller = new AbortController();
  const forwardAbort = () => controller.abort(parent.reason);
  parent.addEventListener('abort', forwardAbort, { once: true });
  const timer = setTimeout(() => {
    controller.abort(new UploadError(`${step} quá ${ms / 1000} giây không phản hồi`, null, 'timeout'));
  }, ms);

  const aborted = new Promise<never>((_resolve, reject) => {
    controller.signal.addEventListener('abort', () => reject(controller.signal.reason), { once: true });
  });

  try {
    return await Promise.race([task(controller.signal), aborted]);
  } finally {
    clearTimeout(timer);
    parent.removeEventListener('abort', forwardAbort);
  }
}
