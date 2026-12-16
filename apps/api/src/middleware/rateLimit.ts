import type { RequestHandler } from 'express';
import type { RateLimitDecision, RateLimiter } from '../lib/rateLimiter.js';
import { HttpError } from './errorHandler.js';

/**
 * Giới hạn theo uid nên phải đứng SAU authGuard.
 * Redis hỏng thì theo `onFailure`:
 * - 'allow' (mặc định, kèm log): mất giới hạn tạm thời ít hại hơn là không ai đăng ảnh được.
 * - 'deny': cho route mà mỗi lượt gọi đều tốn tiền.
 */
export function createRateLimit(limiter: RateLimiter, onFailure: 'allow' | 'deny' = 'allow'): RequestHandler {
  return async (req, res, next) => {
    let decision: RateLimitDecision = { allowed: true };
    try {
      decision = await limiter.consume(req.user!.uid);
    } catch (error) {
      const reason = error instanceof Error ? error.message : error;
      if (onFailure === 'deny') {
        console.error('[api] request refused, Redis is unavailable:', reason);
        throw new HttpError(503, 'This feature is temporarily unavailable, try again later');
      }
      console.error('[api] rate limit skipped, Redis is unavailable:', reason);
    }
    if (decision.allowed) {
      next();
      return;
    }
    const seconds = Math.ceil(decision.retryAfterMs / 1_000);
    res.setHeader('Retry-After', String(seconds));
    res.status(429).json({ error: `Too many requests, try again in ${seconds} seconds` });
  };
}
