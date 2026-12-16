import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Router, type RequestHandler } from 'express';
import type { StreamCaption } from '../lib/captionModel.js';
import type { RateLimiter } from '../lib/rateLimiter.js';
import { CaptionDraftSchema } from '../lib/schemas.js';
import { HttpError } from '../middleware/errorHandler.js';
import { createRateLimit } from '../middleware/rateLimit.js';

/** Hai phần đi cùng nhau: không có giới hạn thì không mở, vì mỗi lượt gọi đều tốn tiền. */
export interface CaptionAssistant {
  stream: StreamCaption;
  limiter: RateLimiter;
}

const describe = (error: unknown) => (error instanceof Error ? error.message : error);

/** pipeline báo mã này khi phía nhận đóng trước: người dùng bấm Dừng hoặc rời trang, không phải lỗi. */
const isClientDisconnect = (error: unknown) =>
  error instanceof Error && 'code' in error && error.code === 'ERR_STREAM_PREMATURE_CLOSE';

async function* startingWith(first: string, rest: AsyncIterator<string>) {
  yield first;
  yield* { [Symbol.asyncIterator]: () => rest };
}

export function createCaptionsRouter(authGuard: RequestHandler, assistant?: CaptionAssistant) {
  const router = Router();
  if (!assistant) {
    router.post('/suggest', authGuard, () => {
      throw new HttpError(503, 'Caption suggestions are not configured');
    });
    return router;
  }

  // POST /api/v2/captions/suggest { draft } -> text/plain, từng đoạn ngay khi model viết ra.
  router.post('/suggest', authGuard, createRateLimit(assistant.limiter, 'deny'), async (req, res) => {
    const { draft } = CaptionDraftSchema.parse(req.body);

    // Người dùng bấm Dừng hoặc đóng trang: ngừng gọi model ngay để không trả tiền cho phần không ai đọc.
    const abort = new AbortController();
    res.on('close', () => abort.abort());

    const words = assistant.stream(draft, abort.signal)[Symbol.asyncIterator]();
    // Chờ đoạn đầu tiên rồi mới gửi header: model lỗi ngay từ đầu thì còn kịp trả mã lỗi đúng.
    const first = await words.next().catch((error: unknown) => {
      if (!abort.signal.aborted) console.error('[api] caption model failed:', describe(error));
      return undefined;
    });
    if (abort.signal.aborted) return;
    if (!first || first.done) throw new HttpError(502, 'The AI service did not answer, try again');

    res.set({ 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    try {
      await pipeline(Readable.from(startingWith(first.value, words)), res);
    } catch (error) {
      // pipeline đã cắt kết nối, nên client biết đoạn chữ này chưa trọn vẹn. Không dựa vào abort.signal ở đây:
      // model lỗi cũng làm kết nối đóng, signal lúc này luôn là đã huỷ.
      if (!isClientDisconnect(error)) console.error('[api] caption stream interrupted:', describe(error));
    }
  });

  return router;
}
