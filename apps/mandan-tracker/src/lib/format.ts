import type { Mood } from '../data/schema';
import type { Result } from './streaks';

const dateFormatter = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });

/** "2026-12-13" -> "13/12/2026" (UTC để không lệch ngày theo múi giờ máy). */
export function formatDate(isoDate: string): string {
  return dateFormatter.format(new Date(`${isoDate}T00:00:00Z`));
}

/** Chữ viết tắt hiển thị trên badge (tiếng Việt). */
export const RESULT_SHORT: { [key in Result]: string } = { W: 'T', D: 'H', L: 'B' };

export const MOOD_LABEL: { [key in Mood]: string } = {
  angry: 'Tức giận',
  sad: 'Buồn',
  hopeful: 'Vẫn hy vọng',
  ironic: 'Mỉa mai',
};

/** 2 -> "Lên 2 bậc", -1 -> "Tụt 1 bậc", 0 -> "Giữ nguyên". */
export function describeMovement(movement: number): string {
  if (movement === 0) return 'Giữ nguyên';
  return `${movement > 0 ? 'Lên' : 'Tụt'} ${Math.abs(movement)} bậc`;
}

/** 3 -> "+3", -17 -> "−17" (dấu trừ thật để trình đọc màn hình đọc đúng). */
export function formatGoalDifference(value: number): string {
  if (value === 0) return '0';
  return `${value > 0 ? '+' : '−'}${Math.abs(value)}`;
}
