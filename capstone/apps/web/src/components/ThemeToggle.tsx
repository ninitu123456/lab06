import { useState } from 'react';
import { applyTheme, safeLocalStorage, storeTheme, type Theme } from '../app/theme';

function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

/** Nút bật/tắt giao diện tối: một <button> với aria-pressed, nhãn không đổi (WCAG 4.1.2). */
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(currentTheme);

  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    storeTheme(safeLocalStorage(), next);
    setTheme(next);
  };

  return (
    <button type="button" className="button button--ghost" aria-pressed={theme === 'dark'} onClick={toggle}>
      <span aria-hidden="true">{theme === 'dark' ? '☾' : '☀'}</span> Giao diện tối
    </button>
  );
}