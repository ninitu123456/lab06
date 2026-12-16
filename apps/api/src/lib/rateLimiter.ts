import { z } from 'zod';
import type { Redis } from './redis.js';

export interface RateLimitRule {
  /** Tên nhóm, để mỗi endpoint đếm riêng. */
  name: string;
  limit: number;
  windowMs: number;
}

export type RateLimitDecision = { allowed: true } | { allowed: false; retryAfterMs: number };

export interface RateLimiter {
  /** Tính một lượt cho `id`. Ném lỗi khi không hỏi được nơi lưu bộ đếm. */
  consume: (id: string) => Promise<RateLimitDecision>;
}

/**
 * Cửa sổ trượt dạng bộ đếm: số lượt của cửa sổ trước giảm dần theo phần còn nằm trong 60 giây gần nhất.
 * Cửa sổ cố định cho dồn gấp đôi giới hạn ngay quanh thời điểm chuyển cửa sổ; cách này chỉ mở lại dần từng lượt.
 * Đây là số xấp xỉ: nó coi các lượt cũ rải đều, không nhớ từng thời điểm, đổi lại mỗi người chỉ tốn 2 số đếm.
 *
 * Đọc rồi ghi phải nằm trong MỘT script, vì Redis chạy script nguyên khối: tách ra thì nhiều request
 * cùng lúc sẽ cùng đọc thấy "còn chỗ". Lượt bị từ chối không được đếm, nên bấm liên tục không tự khoá mình.
 */
const CONSUME = `
local current = tonumber(redis.call('GET', KEYS[1]) or '0')
local previous = tonumber(redis.call('GET', KEYS[2]) or '0')
local limit, window, elapsed = tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3])
if previous * (window - elapsed) / window + current + 1 > limit then
  return {0, current, previous}
end
current = redis.call('INCR', KEYS[1])
if current == 1 then redis.call('PEXPIRE', KEYS[1], window * 2) end
return {1, current, previous}
`;

const ReplySchema = z.tuple([z.number(), z.number(), z.number()]);

/** Thời điểm (tính từ đầu cửa sổ) mà `decaying` lượt cũ phai bớt đến khi còn đủ chỗ cho một lượt mới. */
const roomAt = (decaying: number, room: number, windowMs: number) =>
  decaying <= room ? 0 : windowMs * (1 - room / decaying);

export function retryAfterMs(rule: RateLimitRule, elapsedMs: number, current: number, previous: number): number {
  const { limit, windowMs } = rule;
  const wait =
    current + 1 <= limit
      ? roomAt(previous, limit - 1 - current, windowMs) - elapsedMs
      : windowMs - elapsedMs + roomAt(current, limit - 1, windowMs);
  return Math.max(1, Math.ceil(wait));
}

export function createRedisRateLimiter(redis: Redis, rule: RateLimitRule, now: () => number = Date.now): RateLimiter {
  return {
    async consume(id) {
      const time = now();
      const index = Math.floor(time / rule.windowMs);
      const elapsedMs = time % rule.windowMs;
      // {…} giữ hai key trên cùng một node nếu sau này dùng Redis Cluster.
      const key = (window: number) => `rl:${rule.name}:{${id}}:${window}`;
      const reply = await redis.eval(CONSUME, {
        keys: [key(index), key(index - 1)],
        arguments: [String(rule.limit), String(rule.windowMs), String(elapsedMs)],
      });
      const [allowed, current, previous] = ReplySchema.parse(reply);
      return allowed === 1
        ? { allowed: true }
        : { allowed: false, retryAfterMs: retryAfterMs(rule, elapsedMs, current, previous) };
    },
  };
}
