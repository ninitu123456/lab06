import { z } from 'zod';
import { UploadError } from './mediaUpload';

/** Phải khớp CaptionDraftSchema ở apps/api. */
export const CaptionDraftSchema = z
  .string()
  .trim()
  .min(10, { error: 'Viết ít nhất 10 ký tự vào ô mô tả để có nội dung gợi ý.' })
  .max(500, { error: 'Mô tả tối đa 500 ký tự.' });

/** Không có chữ mới trong khoảng này thì coi như đứt: có proxy giữ kết nối mở mãi dù server đã đóng. */
export const IDLE_TIMEOUT_MS = 20_000;

function httpError(res: Response): UploadError {
  if (res.status === 429) {
    const seconds = Number(res.headers.get('Retry-After'));
    return new UploadError(`Bạn xin gợi ý quá nhanh, hãy thử lại sau ${seconds > 0 ? `${seconds} giây` : 'ít phút'}.`, 429);
  }
  if (res.status === 503) return new UploadError('Tính năng gợi ý đang tắt. Bạn vẫn tự viết mô tả được.', 503);
  return new UploadError('Chưa viết được gợi ý. Hãy thử lại.', res.status);
}

/** Gọi API gợi ý và đưa từng đoạn chữ ra `onPiece` ngay khi tới. Chỉ kết thúc êm khi nhận đủ toàn bộ. */
export async function streamCaption(
  draft: string,
  idToken: string,
  onPiece: (piece: string) => void,
  signal: AbortSignal,
): Promise<void> {
  const idle = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const restartTimer = () => {
    clearTimeout(timer);
    timer = setTimeout(() => idle.abort(), IDLE_TIMEOUT_MS);
  };

  restartTimer();
  try {
    const res = await fetch('/api/v2/captions/suggest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ draft }),
      signal: AbortSignal.any([signal, idle.signal]),
    });
    if (!res.ok) throw httpError(res);
    if (!res.body) throw new UploadError('Chưa viết được gợi ý. Hãy thử lại.');

    // stream: true giữ lại byte của ký tự tiếng Việt bị cắt đôi giữa hai đoạn.
    const decoder = new TextDecoder();
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      restartTimer();
      onPiece(decoder.decode(value, { stream: true }));
    }
    onPiece(decoder.decode());
  } catch (error) {
    if (error instanceof UploadError || signal.aborted) throw error;
    throw new UploadError('Mất kết nối khi đang viết gợi ý. Hãy thử lại.', null, idle.signal.aborted ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
  }
}
