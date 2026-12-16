import type { RequestHandler } from 'express';
import type { RateLimitDecision, RateLimiter } from '../lib/rateLimiter.js';

/**
 * Giới hạn theo uid nên phải đứng SAU authGuard.
 * Redis hỏng thì cho qua (kèm log): mất giới hạn tạm thời ít hại hơn là không ai đăng ảnh được.
 */
export function createRateLimit(limiter: RateLimiter): RequestHandler {
  return async (req, res, next) => {
    let decision: RateLimitDecision = { allowed: true };
    try {
      decision = await limiter.consume(req.user!.uid);
    } catch (error) {
      console.error('[api] rate limit skipped, Redis is unavailable:', error instanceof Error ? error.message : error);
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
