export type TimeName = 'sunrise' | 'afternoon' | 'night';
export type WeatherName = 'clear' | 'rain' | 'maple';
// Back-compat for existing imports (U1)
export type ThemeName = TimeName;

const TIME_KEY = 'eqimg.time';
const WEATHER_KEY = 'eqimg.weather';
const OLD_THEME_KEY = 'eqimg.theme';
const OLD_RAIN_KEY = 'eqimg.rain';

function readStorage(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function writeStorage(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* ignore */ }
}

export function readTime(): TimeName {
  const v = readStorage(TIME_KEY);
  if (v === 'sunrise' || v === 'afternoon' || v === 'night') return v;
  const old = readStorage(OLD_THEME_KEY);
  if (old === 'sunrise' || old === 'night') return old;
  if (old === 'maple') return 'afternoon';
  return 'sunrise';
}

export function saveTime(time: TimeName): void { writeStorage(TIME_KEY, time); }

export function readWeather(): WeatherName {
  const v = readStorage(WEATHER_KEY);
  if (v === 'clear' || v === 'rain' || v === 'maple') return v;
  const oldRain = readStorage(OLD_RAIN_KEY);
  if (oldRain === 'on') return 'rain';
  if (oldRain === 'off') return 'clear';
  return 'clear';
}

export function saveWeather(weather: WeatherName): void { writeStorage(WEATHER_KEY, weather); }

export function applyTime(root: HTMLElement, time: TimeName): void {
  root.dataset.time = time;
}

// Back-compat aliases used by current main.ts
export function readTheme(): ThemeName { return readTime(); }
export function saveTheme(theme: ThemeName): void { saveTime(theme); }
export function applyTheme(root: HTMLElement, theme: ThemeName): void { applyTime(root, theme); }
