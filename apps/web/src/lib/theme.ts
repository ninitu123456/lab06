import { z } from 'zod';

const ThemeSchema = z.enum(['light', 'dark']);
export type Theme = z.infer<typeof ThemeSchema>;

/** Phải khớp public/theme.js, nơi đọc khoá này trước khi React chạy. */
export const THEME_KEY = 'lab06-theme';

export const toTheme = (value: unknown): Theme | null => ThemeSchema.safeParse(value).data ?? null;

/**
 * Lựa chọn cần lưu sau khi bấm nút. Chọn đúng theme của hệ điều hành thì không lưu gì:
 * app quay lại đi theo hệ điều hành, kể cả khi máy tự đổi sáng tối theo giờ.
 */
export function nextChoice(choice: Theme | null, system: Theme): Theme | null {
  const next: Theme = (choice ?? system) === 'dark' ? 'light' : 'dark';
  return next === system ? null : next;
}
