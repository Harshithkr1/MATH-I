import '@fontsource/lexend-zetta/latin-200.css';
import '@fontsource/lexend-zetta/latin-300.css';
import './inter-latin.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { encode, decode } from '../core/codec';
import { decodeText, EqFormatError } from '../core/format';
import { exactPixelPercent, psnr } from '../core/metrics';
import { drawRawImage, loadImage } from './image-io';
import { equationFilename, getPlatform } from './platform';
import type { WorkerRequest, WorkerResponse } from './worker';
import WorkerCtor from './worker?worker&inline';
import { applyTheme, readTheme, saveTheme, type ThemeName } from './theme';
import { setupParallax } from './parallax';
import { setupRain } from './rain';

// Do not register the SW in Electron/Capacitor (file:, capacitor:, etc.).
if (location.protocol === 'https:' || location.hostname === 'localhost') {
  registerSW({ immediate: true });
}

const MAX_TEXTAREA = 20000;
const PREVIEW_CHARS = 2000;
const platform = getPlatform();

let nextId = 1;
let worker: Worker | null = null;
let workerBroken = false;
const pending = new Map<number, { resolve: (v: WorkerResponse) => void; reject: (e: Error) => void }>();

function getWorker(): Worker | null {
  if (workerBroken) return null;
  if (worker) return worker;
  try {
    worker = new WorkerCtor();
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      const entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      if (msg.ok) entry.resolve(msg);
      else {
        const err = new Error(msg.error);
        err.name = msg.name;
        entry.reject(err);
      }
    };
    worker.onerror = () => {
      workerBroken = true;
      for (const [, entry] of pending) entry.reject(new Error('Worker failed'));
      pending.clear();
      worker = null;
    };
    return worker;
  } catch {
    workerBroken = true;
    worker = null;
    return null;
  }
}

function runInWorker(request: WorkerRequest): Promise<WorkerResponse> {
  const w = getWorker();
  if (!w) return runOnMainThread(request);
  return new Promise((resolve, reject) => {
    pending.set(request.id, { resolve, reject });
    w.postMessage(request);
  });
}

async function runOnMainThread(request: WorkerRequest): Promise<WorkerResponse> {
  try {
    if (request.type === 'encode') {
      const text =
        request.mode === 'exact'
          ? encode(request.image, { mode: 'exact' })
          : encode(request.image, { mode: 'lossy', keepFraction: request.keepFraction });
      return { id: request.id, ok: true, type: 'encode', text };
    }
    const decoded = decodeText(request.text);
    const image = decode(request.text);
    return { id: request.id, ok: true, type: 'decode', image, checksumOk: decoded.checksumOk };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const name = error instanceof Error ? error.name : 'Error';
    return { id: request.id, ok: false, error: message, name };
  }
}

async function run(request: Omit<WorkerRequest, 'id'>): Promise<WorkerResponse> {
  const withId = { ...request, id: nextId++ } as WorkerRequest;
  const result = await runInWorker(withId);
  if (!result.ok) {
    const err = new Error(result.error);
    err.name = result.name;
    throw err;
  }
  return result;
}

async function runEncode(image: import('../core/codec').RawImage, mode: 'exact' | 'lossy', keepFraction: number): Promise<string> {
  const result = await run({ type: 'encode', image, mode, keepFraction } as Omit<WorkerRequest, 'id'>);
  if (!result.ok || result.type !== 'encode') throw new Error('Unexpected worker response');
  return result.text;
}

async function runDecode(text: string): Promise<{ image: import('../core/codec').RawImage; checksumOk: boolean }> {
  const result = await run({ type: 'decode', text } as Omit<WorkerRequest, 'id'>);
  if (!result.ok || result.type !== 'decode') throw new Error('Unexpected worker response');
  return { image: result.image, checksumOk: result.checksumOk };
}

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('Missing #app');

app.innerHTML = `
  <div class="stage" id="stage">
    <div class="backdrop" id="backdrop" aria-hidden="true"></div>
    <canvas id="rain-canvas" aria-hidden="true"></canvas>

    <div class="scene">
      <div class="topbar">
        <div class="pill brand" aria-label="EqImage">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
            <path d="M2 12c2.5 0 2.5-6 5-6s2.5 12 5 12 2.5-6 5-6 2.5 3 5 3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
            <path d="M2 18h20" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity=".55"/>
          </svg>
          <span class="brand-name">EqImage</span>
        </div>

        <div class="pill" role="group" aria-label="Mode and effects">
          <span class="pill-label">Mode</span>
          <select id="mode-select" class="pill-select" aria-label="Mode">
            <option value="exact" selected>Exact</option>
            <option value="lossy">Lossy</option>
          </select>
          <button id="rain-toggle" class="pill-btn" type="button" aria-pressed="false">Equation rain</button>
        </div>
      </div>

      <div class="center">
        <div class="photo-card" id="photo-card">
          <div class="photo-frame">
            <canvas id="preview-canvas" width="1" height="1" aria-label="Resized picture preview"></canvas>
          </div>
          <div class="photo-caption" id="photo-caption">Choose a photo to begin.</div>
          <canvas id="result-canvas" width="1" height="1" class="hidden" aria-label="Photo made from equation"></canvas>
        </div>

        <section class="equation-panel" aria-labelledby="equation-panel-title">
          <div class="panel-head">
            <h2 class="panel-title" id="equation-panel-title">Equation</h2>
            <div class="panel-meta"><span id="stat-chars">0</span> chars</div>
          </div>

          <label class="sr-only" for="equation-text">Equation text</label>
          <textarea id="equation-text" class="equation-preview" spellcheck="false" placeholder="Paste an EQ1 equation here"></textarea>
          <p id="text-note" class="panel-note hidden"></p>
          <p id="checksum-warning" class="warning hidden">The equation text was changed or cut off.</p>
          <p id="status-a" class="status-line" aria-live="polite"></p>
          <p id="status-b" class="status-line" aria-live="polite"></p>

          <div class="stats-row" aria-label="Details">
            <span>Size: <b id="stat-size">-</b></span>
            <span>Exact: <b id="stat-exact">-</b></span>
            <span>PSNR: <b id="stat-psnr">-</b></span>
            <span>Pixels: <b id="stat-pixels">-</b></span>
          </div>

          <div class="popover-actions" style="margin-top:12px">
            <button id="use-equation" class="mini-btn" type="button">Use this equation</button>
            <button id="clear-equation" class="mini-btn" type="button">Clear</button>
            <button id="download-photo" class="mini-btn" type="button">Download photo</button>
          </div>
        </section>
      </div>

      <div class="bottombar">
        <div class="pill theme-dots" role="group" aria-label="Theme">
          <span class="pill-label">Theme</span>
          <button class="dot" type="button" data-theme-dot="sunrise" aria-label="Sunrise theme" aria-pressed="true"></button>
          <button class="dot" type="button" data-theme-dot="night" aria-label="Night theme" aria-pressed="false"></button>
          <button class="dot" type="button" data-theme-dot="afternoon" aria-label="Afternoon theme" aria-pressed="false"></button>
        </div>

        <div class="settings-wrap">
          <button id="settings-toggle" class="pill pill-btn" type="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="settings-popover">Settings</button>
          <div class="popover" id="settings-popover" role="dialog" aria-label="Settings" hidden>
            <p class="popover-title">Settings</p>

            <div class="field">
              <label for="photo-input">Photo</label>
              <input id="photo-input" type="file" accept="image/*">
            </div>

            <div class="field">
              <label for="size-select">Size (longest side)</label>
              <select id="size-select">
                <option value="64">64 px</option>
                <option value="128" selected>128 px</option>
                <option value="256">256 px</option>
              </select>
            </div>

            <div class="field">
              <label for="color-select">Colour</label>
              <select id="color-select">
                <option value="color" selected>Colour</option>
                <option value="grey">Grey</option>
              </select>
            </div>

            <div class="field" id="keep-field">
              <label for="keep-slider">Share of terms kept: <span id="keep-value">20</span>%</label>
              <input id="keep-slider" type="range" min="1" max="100" value="20">
            </div>

            <div class="popover-actions">
              <button id="copy-equation" class="mini-btn" type="button">Copy equation</button>
              <button id="download-equation" class="mini-btn" type="button">Download equation</button>
              <button id="load-equation" class="mini-btn" type="button">Load equation file</button>
            </div>

            <p class="panel-note" style="margin-top:10px">All processing happens on your device.</p>
          </div>
        </div>

        <div class="pill" style="padding:4px;">
          <button id="make-equation" class="action-btn" type="button">
            Make equation
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false"><path d="M5 12h14m-6-5 5 5-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
          <button id="make-photo" class="action-btn hidden" type="button">
            Make photo
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false"><path d="M5 12h14m-6-5 5 5-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </button>
        </div>
      </div>
    </div>
  </div>
`;

const photoInput = document.getElementById('photo-input') as HTMLInputElement;
const sizeSelect = document.getElementById('size-select') as HTMLSelectElement;
const colorSelect = document.getElementById('color-select') as HTMLSelectElement;
const modeSelect = document.getElementById('mode-select') as HTMLSelectElement;
const keepField = document.getElementById('keep-field') as HTMLDivElement;
const keepSlider = document.getElementById('keep-slider') as HTMLInputElement;
const keepValue = document.getElementById('keep-value') as HTMLSpanElement;
const makeEquationBtn = document.getElementById('make-equation') as HTMLButtonElement;
const useEquationBtn = document.getElementById('use-equation') as HTMLButtonElement;
const copyEquationBtn = document.getElementById('copy-equation') as HTMLButtonElement;
const downloadEquationBtn = document.getElementById('download-equation') as HTMLButtonElement;
const statusA = document.getElementById('status-a') as HTMLParagraphElement;
const previewCanvas = document.getElementById('preview-canvas') as HTMLCanvasElement;
const statSize = document.getElementById('stat-size') as HTMLSpanElement;
const statChars = document.getElementById('stat-chars') as HTMLSpanElement;
const statExact = document.getElementById('stat-exact') as HTMLSpanElement;
const statPsnr = document.getElementById('stat-psnr') as HTMLSpanElement;
const statPixels = document.getElementById('stat-pixels') as HTMLSpanElement;

const equationText = document.getElementById('equation-text') as HTMLTextAreaElement;
const textNote = document.getElementById('text-note') as HTMLParagraphElement;
const makePhotoBtn = document.getElementById('make-photo') as HTMLButtonElement;
const clearEquationBtn = document.getElementById('clear-equation') as HTMLButtonElement;
const loadEquationBtn = document.getElementById('load-equation') as HTMLButtonElement;
const downloadPhotoBtn = document.getElementById('download-photo') as HTMLButtonElement;
const statusB = document.getElementById('status-b') as HTMLParagraphElement;
const checksumWarning = document.getElementById('checksum-warning') as HTMLParagraphElement;
const resultCanvas = document.getElementById('result-canvas') as HTMLCanvasElement;

const stage = document.getElementById('stage') as HTMLDivElement;
const backdrop = document.getElementById('backdrop') as HTMLDivElement;
const photoCard = document.getElementById('photo-card') as HTMLDivElement;
const photoCaption = document.getElementById('photo-caption') as HTMLDivElement;
const rainCanvas = document.getElementById('rain-canvas') as HTMLCanvasElement;
const rainToggle = document.getElementById('rain-toggle') as HTMLButtonElement;
const settingsToggle = document.getElementById('settings-toggle') as HTMLButtonElement;
const settingsPopover = document.getElementById('settings-popover') as HTMLDivElement;

let fullEquationText = '';
let previewMode = false; // textarea shows a truncated preview of fullEquationText
let lastDecodedSize: { w: number; h: number } | null = null;
let hasEquation = false;

function setStatus(el: HTMLElement, message: string, isError = false): void {
  el.textContent = message;
  el.classList.toggle('error', isError);
}

function setBusy(busy: boolean): void {
  for (const btn of [makeEquationBtn, makePhotoBtn, useEquationBtn, clearEquationBtn, copyEquationBtn, downloadEquationBtn, loadEquationBtn, downloadPhotoBtn]) {
    btn.disabled = busy;
  }
}

function syncModeUi(): void {
  keepField.classList.toggle('hidden', modeSelect.value !== 'lossy');
}

function readCurrentEquation(): string {
  if (previewMode) return fullEquationText;
  return equationText.value;
}

function setEquationText(text: string): void {
  fullEquationText = text;
  if (text.length > MAX_TEXTAREA) {
    previewMode = true;
    equationText.readOnly = true;
    equationText.value = text.slice(0, PREVIEW_CHARS) + `\n... (${text.length - PREVIEW_CHARS} more characters)`;
    textNote.textContent = `Full equation kept in memory (${text.length.toLocaleString()} characters). Clear to paste a different one.`;
    textNote.classList.remove('hidden');
  } else {
    previewMode = false;
    equationText.readOnly = false;
    equationText.value = text;
    textNote.textContent = '';
    textNote.classList.add('hidden');
  }
  statChars.textContent = text.length.toLocaleString();
  hasEquation = text.trim().length > 0;
  syncActionButton();
}

function clearEquation(): void {
  fullEquationText = '';
  previewMode = false;
  equationText.readOnly = false;
  equationText.value = '';
  textNote.textContent = '';
  textNote.classList.add('hidden');
  checksumWarning.classList.add('hidden');
  setStatus(statusB, '');
  hasEquation = false;
  statChars.textContent = '0';
  syncActionButton();
}

function syncActionButton(): void {
  // Keep both real buttons with stable ids/handlers; show the relevant one.
  const showPhoto = hasEquation && document.activeElement !== makeEquationBtn;
  makeEquationBtn.classList.toggle('hidden', showPhoto);
  makePhotoBtn.classList.toggle('hidden', !showPhoto);
}

function showMakeEquation(): void {
  makeEquationBtn.classList.remove('hidden');
  makePhotoBtn.classList.add('hidden');
}
function showMakePhoto(): void {
  makeEquationBtn.classList.add('hidden');
  makePhotoBtn.classList.remove('hidden');
}

modeSelect.addEventListener('change', syncModeUi);
keepSlider.addEventListener('input', () => {
  keepValue.textContent = keepSlider.value;
});

equationText.addEventListener('input', () => {
  if (!previewMode) {
    if (equationText.value.length > MAX_TEXTAREA) setEquationText(equationText.value);
    else {
      fullEquationText = equationText.value;
      statChars.textContent = fullEquationText.length.toLocaleString();
      hasEquation = fullEquationText.trim().length > 0;
      syncActionButton();
    }
  }
});

clearEquationBtn.addEventListener('click', clearEquation);

makeEquationBtn.addEventListener('click', async () => {
  const file = photoInput.files?.[0];
  if (!file) {
    setStatus(statusA, 'Choose a photo first (open Settings).', true);
    openSettings();
    return;
  }

  setBusy(true);
  setStatus(statusA, 'Working...');
  try {
    const maxSide = Number(sizeSelect.value);
    const color = colorSelect.value as 'color' | 'grey';
    const loaded = await loadImage(file, maxSide, color);
    drawRawImage(previewCanvas, loaded.raw);
    // Use the loaded photo as blurred backdrop (object URL, no re-blur per frame).
    setBackdropFromFile(file);
    photoCaption.textContent = `${loaded.raw.w} x ${loaded.raw.h}, ${loaded.raw.channels === 1 ? 'grey' : 'colour'}`;
    statSize.textContent = `${loaded.raw.w} x ${loaded.raw.h}, ${loaded.raw.channels === 1 ? 'grey' : 'colour'}`;

    const mode = modeSelect.value as 'exact' | 'lossy';
    const keepFraction = Number(keepSlider.value) / 100;
    const text = await runEncode(loaded.raw, mode, keepFraction);

    setEquationText(text);

    if (mode === 'exact') {
      statExact.textContent = 'yes';
      statPsnr.textContent = '-';
      statPixels.textContent = '-';
      setStatus(statusA, 'Equation ready. Exact copy verified.');
    } else {
      const roundTrip = decode(text);
      const qualityPsnr = psnr(loaded.raw.data, roundTrip.data);
      const qualityPixels = exactPixelPercent(loaded.raw, roundTrip);
      statExact.textContent = 'no';
      statPsnr.textContent = Number.isFinite(qualityPsnr) ? `${qualityPsnr.toFixed(2)} dB` : 'Inf (identical)';
      statPixels.textContent = `${qualityPixels.toFixed(2)}%`;
      setStatus(statusA, 'Equation ready (lossy).');
    }
    showMakePhoto();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    setStatus(statusA, `Could not make equation: ${message}`, true);
  } finally {
    setBusy(false);
  }
});

useEquationBtn.addEventListener('click', () => {
  if (!fullEquationText) {
    setStatus(statusA, 'Make an equation first.', true);
    return;
  }
  setEquationText(fullEquationText);
  setStatus(statusB, 'Equation ready below. Press "Make photo".');
  checksumWarning.classList.add('hidden');
  showMakePhoto();
});

copyEquationBtn.addEventListener('click', async () => {
  if (!fullEquationText) {
    setStatus(statusA, 'Make an equation first.', true);
    return;
  }
  try {
    await platform.copyText(fullEquationText);
    setStatus(statusA, 'Equation copied.');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    setStatus(statusA, `Could not copy equation: ${message}`, true);
  }
});

downloadEquationBtn.addEventListener('click', async () => {
  if (!fullEquationText) {
    setStatus(statusA, 'Make an equation first.', true);
    return;
  }
  try {
    const name = equationFilename(Number(sizeSelect.value), Number(sizeSelect.value), modeSelect.value as 'exact' | 'lossy');
    const header = fullEquationText.match(/^EQ1\s+(\d+)x(\d+)\s+[13]\s+\d+\s+(exact|lossy)\b/m);
    const filename = header
      ? equationFilename(Number(header[1]), Number(header[2]), header[4] as 'exact' | 'lossy')
      : name;
    await platform.saveText(filename, fullEquationText);
    setStatus(statusA, `Equation downloaded as ${filename}.`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    setStatus(statusA, `Could not download equation: ${message}`, true);
  }
});

loadEquationBtn.addEventListener('click', async () => {
  try {
    const text = await platform.pickTextFile();
    if (text === null) return; // user cancelled
    setEquationText(text);
    checksumWarning.classList.add('hidden');
    setStatus(statusB, 'Equation file loaded. Press "Make photo".');
    showMakePhoto();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    setStatus(statusB, `Could not load equation file: ${message}`, true);
  }
});

downloadPhotoBtn.addEventListener('click', async () => {
  if (resultCanvas.width <= 1 && resultCanvas.height <= 1 && !lastDecodedSize) {
    setStatus(statusB, 'Make a photo first.', true);
    return;
  }
  try {
    const blob = await new Promise<Blob | null>((resolve) => resultCanvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Could not create PNG');
    const size = lastDecodedSize ? `${lastDecodedSize.w}x${lastDecodedSize.h}` : `${resultCanvas.width}x${resultCanvas.height}`;
    const filename = `eqimg-photo-${size}.png`;
    await platform.savePng(filename, blob);
    setStatus(statusB, `Photo downloaded as ${filename}.`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    setStatus(statusB, `Could not download photo: ${message}`, true);
  }
});

makePhotoBtn.addEventListener('click', async () => {
  const text = readCurrentEquation().trim();
  if (!text) {
    setStatus(statusB, 'Paste or load an equation first.', true);
    openSettings();
    return;
  }

  setBusy(true);
  setStatus(statusB, 'Working...');
  checksumWarning.classList.add('hidden');
  try {
    const result = await runDecode(text);
    drawRawImage(resultCanvas, result.image);
    drawRawImage(previewCanvas, result.image); // show result in the main card
    lastDecodedSize = { w: result.image.w, h: result.image.h };
    photoCaption.textContent = `Photo from equation (${result.image.w} x ${result.image.h})`;
    checksumWarning.classList.toggle('hidden', result.checksumOk);
    setStatus(statusB, result.checksumOk ? 'Photo ready.' : 'Photo ready, but the checksum did not match.');
    showMakeEquation();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const isFormat = error instanceof EqFormatError || (error instanceof Error && error.name === 'EqFormatError');
    setStatus(statusB, isFormat ? `Equation error: ${message}` : `Could not make photo: ${message}`, true);
  } finally {
    setBusy(false);
  }
});

// --- backdrop ---
let backdropUrl: string | null = null;
function setBackdropFromFile(file: File): void {
  if (backdropUrl) URL.revokeObjectURL(backdropUrl);
  backdropUrl = URL.createObjectURL(file);
  backdrop.style.backgroundImage = `url("${backdropUrl}")`;
  stage.classList.add('has-photo');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  backdrop.classList.toggle('anim', !reduce);
}

// --- theme ---
const themeDots = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-theme-dot]'));
function setTheme(theme: ThemeName): void {
  applyTheme(document.documentElement, theme);
  saveTheme(theme);
  for (const dot of themeDots) dot.setAttribute('aria-pressed', String(dot.dataset.themeDot === theme));
}
for (const dot of themeDots) {
  dot.addEventListener('click', () => {
    const t = dot.dataset.themeDot as ThemeName;
    if (t === 'sunrise' || t === 'afternoon' || t === 'night') setTheme(t);
  });
}
setTheme(readTheme());

// --- settings popover ---
function openSettings(): void {
  settingsPopover.hidden = false;
  settingsToggle.setAttribute('aria-expanded', 'true');
}
function closeSettings(): void {
  settingsPopover.hidden = true;
  settingsToggle.setAttribute('aria-expanded', 'false');
}
settingsToggle.addEventListener('click', (e) => {
  e.stopPropagation();
  if (settingsPopover.hidden) openSettings(); else closeSettings();
});
document.addEventListener('click', (e) => {
  if (settingsPopover.hidden) return;
  const t = e.target as Node;
  if (!settingsPopover.contains(t) && t !== settingsToggle) closeSettings();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !settingsPopover.hidden) {
    closeSettings();
    settingsToggle.focus();
  }
});

// --- rain ---
const rain = setupRain(rainCanvas);
let rainOn = false;
function setRain(on: boolean): void {
  const small = window.matchMedia('(max-width: 600px)').matches;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  rainOn = on && !small && !reduce;
  rainToggle.setAttribute('aria-pressed', String(rainOn));
  rain.setEnabled(rainOn);
}
rainToggle.addEventListener('click', () => setRain(!rainOn));
// default off on narrow screens / reduced motion
setRain(false);
window.matchMedia('(max-width: 600px)').addEventListener('change', () => { if (rainOn) setRain(rainOn); });

// --- parallax ---
setupParallax(stage, photoCard, backdrop);

syncModeUi();
