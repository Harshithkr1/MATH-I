export type StageTime = 'sunrise' | 'afternoon' | 'night';
export type StageWeather = 'rain' | 'equation' | 'leaves' | 'blossom' | 'fireworks' | 'spotlight' | 'clear';
export type StageMood = 'surprised' | 'shy' | 'happy' | 'annoyed' | 'sleepy' | 'numb';
export interface StageOptions {
  /** Leave out (default) to use the built-in original character. Give a URL only to use your OWN picture instead. */
  characterUrl?: string | null;
  /** Only with characterUrl: extra cut-outs shown while she feels that mood. */
  expressions?: Partial<Record<StageMood, string>>;
  wordmark?: string; time?: StageTime; weather?: StageWeather;
  /** Optional 3D character: URL of a .vrm file (made in VRoid Studio). If the file is missing or broken the built-in 2D character stays. Needs npm packages three and @pixiv/three-vrm. */
  vrmUrl?: string | null;
  /** Idle life: breathing, blinking, hair sway, glances. Default true. */
  life?: boolean;
  /** Her performance from YOUR own video clips (idle, story, smile, surprised, angry, shy, wink, cheer .mp4 in this folder). If idle.mp4 is missing or broken the built-in or own-picture character stays. Touch plays surprised / shy / smile / wink / angry; setActivity('working') plays the whole story; 'done' plays cheer; 'error' plays angry. */
  perform?: string | { base: string } | null;
  /** Called when a scene changes the time on its own (fireworks and spotlight switch to night). */
  onTime?: (t: StageTime) => void;
}
export interface Stage {
  setTime(t: StageTime): void;
  setWeather(w: StageWeather): void;
  setLife(on: boolean): void;
  /** Tell her what the app is doing: 'working' = she roams and cycles numb/happy/angry/surprised/shy; 'done' = happy jump; 'error' = angry; 'idle' = back to normal. */
  setActivity(a: 'idle' | 'working' | 'done' | 'error'): void;
  setPhoto(url: string | null): void;
  setActive(v: boolean): void;
  setMood(name: StageMood | null, seconds?: number): void;
  destroy(): void;
}
export function mountStage(root: HTMLElement, opts?: StageOptions): Stage;
