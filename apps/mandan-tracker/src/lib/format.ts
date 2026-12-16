import type { Result } from './streaks';

const dateFormatter = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });

/** "2026-12-13" -> "13/12/2026" (UTC để không lệch ngày theo múi giờ máy). */
export function formatDate(isoDate: string): string {
  return dateFormatter.format(new Date(`${isoDate}T00:00:00Z`));
}

/** Chữ viết tắt hiển thị trên badge (tiếng Việt). */
export const RESULT_SHORT: { [key in Result]: string } = { W: 'T', D: 'H', L: 'B' };

/** "4 trận thắng liên tiếp", "1 trận hoà", ... */
export function describeStreak(result: Result, length: number): string {
  const noun = { W: 'thắng', D: 'hoà', L: 'thua' }[result];
  return length > 1 ? `${length} trận ${noun} liên tiếp` : `${length} trận ${noun}`;
}