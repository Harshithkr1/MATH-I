export type ThemeName = 'sunrise' | 'night' | 'maple';

const KEY = 'eqimg.theme';

export function readTheme(): ThemeName {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'sunrise' || v === 'night' || v === 'maple') return v;
  } catch {
    /* ignore */
  }
  return 'sunrise';
}

export function saveTheme(theme: ThemeName): void {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* ignore */
  }
}

export function applyTheme(root: HTMLElement, theme: ThemeName): void {
  if (theme === 'sunrise') delete root.dataset.theme;
  else root.dataset.theme = theme;
}
