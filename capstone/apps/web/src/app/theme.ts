export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 's3t-pulse-theme';

type ReadableStorage = Pick<Storage, 'getItem'>;
type WritableStorage = Pick<Storage, 'setItem'>;

/** localStorage có thể ném lỗi (Safari private, iframe bị chặn cookie) -> luôn bọc try/catch. */
export function safeLocalStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function readStoredTheme(storage: ReadableStorage | undefined): Theme | null {
  try {
    const value = storage?.getItem(THEME_STORAGE_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

export function storeTheme(storage: WritableStorage | undefined, theme: Theme): void {
  try {
    storage?.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Không lưu được -> chỉ mất "ghi nhớ", giao diện vẫn đổi bình thường.
  }
}

/** Ưu tiên lựa chọn đã lưu, sau đó tới cài đặt hệ điều hành. */
export function resolveInitialTheme(stored: Theme | null, prefersDark: boolean): Theme {
  return stored ?? (prefersDark ? 'dark' : 'light');
}

export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
}

/** Gọi 1 lần trong main.tsx TRƯỚC khi render -> không nháy màu khi tải trang. */
export function initTheme(): Theme {
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  const theme = resolveInitialTheme(readStoredTheme(safeLocalStorage()), prefersDark);
  applyTheme(theme);
  return theme;
}