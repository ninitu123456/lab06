import { useState, useSyncExternalStore } from 'react';
import { nextChoice, THEME_KEY, toTheme, type Theme } from '../lib/theme';

const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

function subscribe(onChange: () => void) {
  systemDark.addEventListener('change', onChange);
  return () => systemDark.removeEventListener('change', onChange);
}

/** Theme đang hiện và nút chuyển. Lựa chọn nằm ở <html data-theme>, CSS lo phần còn lại. */
export function useTheme() {
  // public/theme.js đã đặt thuộc tính này trước khi React chạy.
  const [choice, setChoice] = useState<Theme | null>(() => toTheme(document.documentElement.dataset.theme));
  const system: Theme = useSyncExternalStore(subscribe, () => systemDark.matches) ? 'dark' : 'light';

  const toggle = () => {
    const next = nextChoice(choice, system);
    if (next) document.documentElement.dataset.theme = next;
    else delete document.documentElement.dataset.theme;
    try {
      if (next) localStorage.setItem(THEME_KEY, next);
      else localStorage.removeItem(THEME_KEY);
    } catch {
      // Không lưu được (trình duyệt chặn): theme vẫn đổi cho lần mở này.
    }
    setChoice(next);
  };

  return { theme: choice ?? system, toggle };
}
