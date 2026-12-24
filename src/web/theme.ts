export type TimeName = 'sunrise' | 'afternoon' | 'night';
export type WeatherName = 'rain' | 'equation' | 'leaves' | 'blossom' | 'fireworks' | 'spotlight' | 'clear';
// Back-compat for existing imports (U1)
export type ThemeName = TimeName;

const TIME_KEY = 'eq.time';
const WEATHER_KEY = 'eq.weather';
const LIFE_KEY = 'eq.life';
const OLD_TIME_KEY = 'eqimg.time';
const OLD_WEATHER_KEY = 'eqimg.weather';
const OLD_THEME_KEY = 'eqimg.theme';
const OLD_RAIN_KEY = 'eqimg.rain';

const TIMES: TimeName[] = ['sunrise', 'afternoon', 'night'];
const WEATHERS: WeatherName[] = ['rain', 'equation', 'leaves', 'blossom', 'fireworks', 'spotlight', 'clear'];

function readStorage(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function writeStorage(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* ignore */ }
}
function asTime(v: string | null): TimeName | null {
  return v && (TIMES as string[]).includes(v) ? (v as TimeName) : null;
}
function asWeather(v: string | null): WeatherName | null {
  if (v === 'maple') return 'leaves';
  return v && (WEATHERS as string[]).includes(v) ? (v as WeatherName) : null;
}

export function readTime(): TimeName {
  const v = asTime(readStorage(TIME_KEY));
  if (v) return v;
  const old = readStorage(OLD_TIME_KEY);
  const oldTime = asTime(old) || (old === 'maple' ? 'afternoon' : null);
  if (oldTime) return oldTime;
  const theme = readStorage(OLD_THEME_KEY);
  if (theme === 'sunrise' || theme === 'night') return theme;
  if (theme === 'maple') return 'afternoon';
  return 'sunrise';
}

export function saveTime(time: TimeName): void { writeStorage(TIME_KEY, time); }

export function readWeather(): WeatherName {
  const v = asWeather(readStorage(WEATHER_KEY));
  if (v) return v;
  const old = asWeather(readStorage(OLD_WEATHER_KEY));
  if (old) return old;
  const oldRain = readStorage(OLD_RAIN_KEY);
  if (oldRain === 'on') return 'rain';
  if (oldRain === 'off') return 'clear';
  return 'rain';
}

export function saveWeather(weather: WeatherName): void { writeStorage(WEATHER_KEY, weather); }

export function readLife(): boolean {
  const v = readStorage(LIFE_KEY);
  if (v === 'off' || v === 'false') return false;
  return true;
}

export function saveLife(on: boolean): void { writeStorage(LIFE_KEY, on ? 'on' : 'off'); }

export function applyTime(root: HTMLElement, time: TimeName): void {
  root.dataset.time = time;
}

// Back-compat aliases used by current main.ts
export function readTheme(): ThemeName { return readTime(); }
export function saveTheme(theme: ThemeName): void { saveTime(theme); }
export function applyTheme(root: HTMLElement, theme: ThemeName): void { applyTime(root, theme); }
