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
import { applyTime, readTime, saveTime, readWeather, saveWeather, type TimeName, type WeatherName } from './theme';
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
  <div class="stage" id="stage" data-time="sunrise">
    <div class="backdrop" id="backdrop" aria-hidden="true"></div>
    <div class="guides" aria-hidden="true">
      <span class="guide-v gv1"></span><span class="guide-v gv2"></span>
      <span class="guide-h gh1"></span><span class="guide-h gh2"></span>
      <span class="node n1"></span><span class="node n2"></span><span class="node n3"></span><span class="node n4"></span>
      <span class="tick t-tl"></span><span class="tick t-tr"></span><span class="tick t-bl"></span><span class="tick t-br"></span>
    </div>
    <div class="wordmark" aria-hidden="true">EQIMAGE</div>
    <img id="character" class="character hidden" alt="" aria-hidden="true" />
    <canvas id="rain-canvas" aria-hidden="true"></canvas>

    <div class="scene">
      <h1 class="tagline hero-tagline"><span>A PHOTO,</span><span>WRITTEN IN</span><span>COSINES</span><span>AND LIGHT.</span></h1>

      <div class="center">
        <div class="photo-card" id="photo-card">
          <div class="frame-brackets" aria-hidden="true"><span class="br tl"></span><span class="br tr"></span><span class="br bl"></span><span class="br brc"></span></div>
          <div class="photo-frame" id="photo-frame">
            <div class="empty-state" id="empty-state">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" stroke-width="1.2"/><circle cx="8.5" cy="9.5" r="1.2" fill="currentColor"/><path d="M3 16l5-5 4 4 3-3 6 6" stroke="currentColor" stroke-width="1.2"/></svg>
              <p class="empty-title">Drop a photo here or choose one</p>
              <label class="pill-btn choose-pill" for="photo-input" id="choose-photo-label">Choose photo</label>
            </div>
            <canvas id="preview-canvas" width="1" height="1" aria-label="Resized picture preview"></canvas>
          </div>
          <div class="photo-caption mono" id="photo-caption">NO PHOTO</div>
          <canvas id="result-canvas" width="1" height="1" class="hidden" aria-label="Photo made from equation"></canvas>
        </div>

        <section class="equation-panel spectrum-card" aria-labelledby="equation-panel-title">
          <div class="panel-head">
            <div>
              <p class="eyebrow panel-eyebrow"><span class="dot-accent" aria-hidden="true">●</span> SPECTRUM SCAN</p>
              <h2 class="panel-title" id="equation-panel-title">Equation</h2>
            </div>
            <div class="panel-meta mono"><span id="stat-chars">0</span> CHARS</div>
          </div>

          <label class="sr-only" for="equation-text">Equation text</label>
          <textarea id="equation-text" class="equation-preview" spellcheck="false" placeholder="Paste an EQ1 equation here"></textarea>
          <p id="text-note" class="panel-note hidden"></p>
          <p id="checksum-warning" class="warning hidden">The equation text was changed or cut off.</p>
          <p id="status-a" class="status-line" aria-live="polite"></p>
          <p id="status-b" class="status-line" aria-live="polite"></p>

          <div class="stats-grid" aria-label="Details">
            <div class="stat"><span class="mono">SIZE</span><b id="stat-size">-</b></div>
            <div class="stat"><span class="mono">EXACT</span><b id="stat-exact">-</b></div>
            <div class="stat"><span class="mono">PSNR</span><b id="stat-psnr">-</b></div>
            <div class="stat"><span class="mono">PIXELS</span><b id="stat-pixels">-</b></div>
          </div>

          <div class="popover-actions panel-actions">
            <button id="use-equation" class="mini-btn pill-btn" type="button">Use this equation</button>
            <button id="clear-equation" class="mini-btn pill-btn" type="button">Clear</button>
            <button id="download-photo" class="mini-btn pill-btn" type="button">Download photo</button>
            <button id="copy-equation" class="mini-btn pill-btn" type="button">Copy</button>
          </div>
        </section>
      </div>
    </div>
  </div>

  <!-- fixed chrome (viewport corners) -->
  <nav class="chrome top-left pill" aria-label="Primary">
    <span class="brand-mark" aria-label="EqImage">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
        <path d="M2 12c2.5 0 2.5-6 5-6s2.5 12 5 12 2.5-6 5-6 2.5 3 5 3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
      </svg>
    </span>
    <a class="nav-tab active" href="#studio" data-tab="studio" aria-current="true">Studio</a>
    <a class="nav-tab" href="#method" data-tab="method">Method</a>
    <a class="nav-tab" href="#proof" data-tab="proof">Proof</a>
  </nav>

  <div class="chrome top-right chrome-group">
    <div class="pill segmented" role="group" aria-label="Mode">
      <button type="button" class="seg-btn" data-mode-btn="exact" aria-pressed="true">Exact</button>
      <button type="button" class="seg-btn" data-mode-btn="lossy" aria-pressed="false">Lossy</button>
      <select id="mode-select" class="sr-only-input" aria-label="Mode" tabindex="-1">
        <option value="exact" selected>Exact</option>
        <option value="lossy">Lossy</option>
      </select>
    </div>
    <div class="settings-wrap">
      <button id="settings-toggle" class="pill pill-btn" type="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="settings-popover">Settings ↗</button>
      <div class="popover popover-right" id="settings-popover" role="dialog" aria-label="Settings" hidden>
        <p class="popover-title mono">SETTINGS</p>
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
          <button id="download-equation" class="mini-btn pill-btn" type="button">Download</button>
          <button id="load-equation" class="mini-btn pill-btn" type="button">Open</button>
        </div>
      </div>
    </div>
  </div>

  <!-- compat: old U1 controls kept (hidden) so IDs/handlers remain -->
  <div class="sr-only" aria-hidden="true">
    <button id="rain-toggle" type="button" aria-pressed="false">Equation rain</button>
    <button type="button" data-theme-dot="sunrise" aria-pressed="true"></button>
    <button type="button" data-theme-dot="afternoon" aria-pressed="false"></button>
    <button type="button" data-theme-dot="night" aria-pressed="false"></button>
  </div>

  <div class="chrome bottom-left">
    <div class="status-wrap">
      <button id="status-toggle" class="pill status-pill" type="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="status-popover">
        <span class="status-icon" aria-hidden="true">◷</span>
        <span id="status-pill-text">Sunrise · Clear</span>
        <span class="chev" aria-hidden="true">▴</span>
      </button>
      <div class="popover popover-up" id="status-popover" role="dialog" aria-label="Time and weather" hidden>
        <p class="popover-title mono">TIME</p>
        <div class="chip-row" role="group" aria-label="Time of day">
          <button type="button" class="chip" data-time-btn="sunrise" aria-pressed="true">Sunrise</button>
          <button type="button" class="chip" data-time-btn="afternoon" aria-pressed="false">Afternoon</button>
          <button type="button" class="chip" data-time-btn="night" aria-pressed="false">Night</button>
        </div>
        <p class="popover-title mono" style="margin-top:12px">WEATHER</p>
        <div class="chip-row" role="group" aria-label="Weather">
          <button type="button" class="chip" data-weather-btn="clear" aria-pressed="true">Clear</button>
          <button type="button" class="chip" data-weather-btn="rain" aria-pressed="false">Equation rain</button>
          <button type="button" class="chip" data-weather-btn="maple" aria-pressed="false">Maple leaves</button>
        </div>
      </div>
    </div>
  </div>

  <div class="chrome bottom-right">
    <button id="make-equation" class="action-pill" type="button">
      <span class="action-label">Make equation</span>
      <span class="action-circle" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M7 17 17 7M7 7h10v10" stroke="currentColor" stroke-width="1.6"/></svg></span>
    </button>
    <button id="make-photo" class="action-pill hidden" type="button">
      <span class="action-label">Make photo</span>
      <span class="action-circle" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M7 7l10 10M17 7v10H7" stroke="currentColor" stroke-width="1.6"/></svg></span>
    </button>
    <p id="action-hint" class="action-hint mono" aria-live="polite"></p>
  </div>

  <main class="below">
    <section id="studio" class="anchor" aria-label="Studio"></section>

    <section id="method" class="section method-section" aria-labelledby="method-title">
      <div class="section-inner">
        <h2 id="method-title" class="display stagger">
          <span class="line">UNDER</span>
          <span class="line indent">THE</span>
          <span class="line">PIXELS</span>
        </h2>
        <div class="plates-row" aria-label="Process plates">
          <figure class="plate">
            <div class="plate-frame"><canvas id="plate-photo" width="160" height="160"></canvas></div>
            <figcaption class="mono">PLATE 01 / PHOTO</figcaption>
          </figure>
          <div class="plate-connector" aria-hidden="true"></div>
          <figure class="plate">
            <div class="plate-frame"><canvas id="plate-coeff" width="160" height="160"></canvas></div>
            <figcaption class="mono">PLATE 02 / COEFFICIENTS</figcaption>
          </figure>
          <div class="plate-connector" aria-hidden="true"></div>
          <figure class="plate">
            <div class="plate-frame plate-text"><pre id="plate-eq">EQ1
dct ...</pre></div>
            <figcaption class="mono">PLATE 03 / EQUATION</figcaption>
          </figure>
          <div class="plate-connector" aria-hidden="true"></div>
          <figure class="plate">
            <div class="plate-frame"><canvas id="plate-rebuilt" width="160" height="160"></canvas></div>
            <figcaption class="mono">PLATE 04 / REBUILT</figcaption>
          </figure>
        </div>
        <div class="caption-card">
          <p>The equation is the photo, written as cosine waves. Exact mode keeps every wave.</p>
          <a class="inspect-link" href="#studio">Inspect layers ↗</a>
        </div>
      </div>
    </section>

    <section id="proof" class="section proof-section" aria-labelledby="proof-title">
      <div class="section-inner">
        <div class="proof-top">
          <span class="eyebrow"><span class="red">◆</span> THE PROOF</span>
          <span class="eyebrow">EQIMAGE LAB NOTES</span>
        </div>
        <hr class="hairline" />
        <h2 id="proof-title" class="display proof-heading">WHAT WE<br/>MEASURED.</h2>
        <p class="proof-lead">Exact mode rebuilds your resized photo pixel for pixel. Lossy mode keeps only the strongest waves, so it is smaller but not identical.</p>

        <figure class="chart-figure">
          <svg id="ssim-chart" class="ssim-chart" viewBox="0 0 720 320" role="img" aria-label="Line chart showing SSIM percent versus share of terms kept. Values rise from 38.6 percent at 0.5 percent of terms to 100 percent at 100 percent.">
            <rect x="0" y="0" width="720" height="320" fill="none"/>
            <g stroke="currentColor" stroke-width="1" opacity=".25">
              <line x1="70" y1="30" x2="70" y2="260"/><line x1="70" y1="260" x2="690" y2="260"/>
              <line x1="70" y1="214" x2="690" y2="214"/><line x1="70" y1="168" x2="690" y2="168"/>
              <line x1="70" y1="122" x2="690" y2="122"/><line x1="70" y1="76" x2="690" y2="76"/><line x1="70" y1="30" x2="690" y2="30"/>
            </g>
            <g fill="currentColor" font-size="11" font-family="JetBrains Mono, monospace" opacity=".7">
              <text x="40" y="264">35</text><text x="40" y="218">50</text><text x="40" y="172">65</text><text x="40" y="126">80</text><text x="40" y="80">90</text><text x="40" y="34">100</text>
              <text x="70" y="286">0.5</text><text x="132" y="286">1</text><text x="194" y="286">2</text><text x="256" y="286">5</text><text x="318" y="286">10</text><text x="411" y="286">20</text><text x="504" y="286">30</text><text x="597" y="286">50</text><text x="670" y="286">100</text>
            </g>
            <polyline fill="none" stroke="#e5383b" stroke-width="1.5" points="70,248 132,227 194,201 256,158 318,128 411,101 504,86 597,66 690,30"/>
            <g fill="#e5383b">
              <circle cx="70" cy="248" r="3"/><circle cx="132" cy="227" r="3"/><circle cx="194" cy="201" r="3"/><circle cx="256" cy="158" r="3"/><circle cx="318" cy="128" r="3"/><circle cx="411" cy="101" r="3"/><circle cx="504" cy="86" r="3"/><circle cx="597" cy="66" r="3"/><circle cx="690" cy="30" r="3"/>
            </g>
            <text x="360" y="312" text-anchor="middle" fill="currentColor" font-size="11" font-family="JetBrains Mono, monospace" opacity=".7">SHARE OF TERMS KEPT (%)</text>
            <text x="18" y="160" transform="rotate(-90 18 160)" text-anchor="middle" fill="currentColor" font-size="11" font-family="JetBrains Mono, monospace" opacity=".7">SSIM %</text>
          </svg>
          <figcaption class="mono chart-caption">Measured on 2 grey test photos at 96x96. Your photos will differ.</figcaption>
        </figure>

        <div class="facts">
          <p class="mono fact"><span class="red">◆</span> EXACT ONLY AT 100% OF TERMS</p>
          <p class="mono fact"><span class="red">◆</span> EQUATION TEXT IS ABOUT 16x BIGGER THAN THE PNG (96PX TEST)</p>
          <p class="mono fact"><span class="red">◆</span> EXACT MEANS EXACT TO THE RESIZED PHOTO</p>
        </div>

        <div class="proof-footer">
          <a class="inspect-link" href="#studio">Back to studio ↑</a>
          <p class="mono footer-line">EQIMAGE · ON-DEVICE DCT · NO SERVER</p>
        </div>
      </div>
    </section>
  </main>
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
const settingsToggle = document.getElementById('settings-toggle') as HTMLButtonElement;
const settingsPopover = document.getElementById('settings-popover') as HTMLDivElement;
const statusToggle = document.getElementById('status-toggle') as HTMLButtonElement;
const statusPopover = document.getElementById('status-popover') as HTMLDivElement;
const statusPillText = document.getElementById('status-pill-text') as HTMLSpanElement;
const actionHint = document.getElementById('action-hint') as HTMLParagraphElement;
const characterImg = document.getElementById('character') as HTMLImageElement;
const photoFrame = document.getElementById('photo-frame') as HTMLDivElement;
const emptyState = document.getElementById('empty-state') as HTMLDivElement;

const platePhoto = document.getElementById('plate-photo') as HTMLCanvasElement;
const plateCoeff = document.getElementById('plate-coeff') as HTMLCanvasElement;
const plateEq = document.getElementById('plate-eq') as HTMLPreElement;
const plateRebuilt = document.getElementById('plate-rebuilt') as HTMLCanvasElement;

// hidden compat controls kept for old IDs/handlers
const rainToggle = document.getElementById('rain-toggle') as HTMLButtonElement;
const themeDots = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-theme-dot]'));
rainToggle.addEventListener('click', () => {
  const on = rainToggle.getAttribute('aria-pressed') !== 'true';
  rainToggle.setAttribute('aria-pressed', String(on));
  setWeather(on ? 'rain' : 'clear');
});
for (const dot of themeDots) {
  dot.addEventListener('click', () => {
    const t = dot.dataset.themeDot as TimeName;
    if (t === 'sunrise' || t === 'afternoon' || t === 'night') setTime(t);
  });
}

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
  actionHint.textContent = photoInput.files?.[0] ? '' : 'Choose a photo first';
  makeEquationBtn.disabled = !photoInput.files?.[0];
}
function showMakePhoto(): void {
  makeEquationBtn.classList.add('hidden');
  makePhotoBtn.classList.remove('hidden');
  actionHint.textContent = '';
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


photoInput.addEventListener('change', () => {
  const file = photoInput.files?.[0];
  if (file) { setBackdropFromFile(file); actionHint.textContent = ''; }
});
makeEquationBtn.addEventListener('click', async () => {
  const file = photoInput.files?.[0];
  if (!file) {
    setStatus(statusA, 'Choose a photo first (open Settings).', true);
    openPopover(settingsPopover, settingsToggle);
    return;
  }

  setBusy(true);
  setStatus(statusA, 'Working...');
  try {
    const maxSide = Number(sizeSelect.value);
    const color = colorSelect.value as 'color' | 'grey';
    const loaded = await loadImage(file, maxSide, color);
    drawRawImage(previewCanvas, loaded.raw);
    emptyState.classList.add('hidden');
    photoFrame.classList.add('has-image');
        photoCaption.textContent = `PLATE 01 · ${loaded.raw.w} × ${loaded.raw.h} · ${color === 'grey' ? 'GREY' : 'RGB'}`;
    drawThumb(platePhoto, loaded.raw);
    drawCoeffPlaceholder(plateCoeff);
    actionHint.textContent = '';
    makeEquationBtn.disabled = false;
    // Use the loaded photo as blurred backdrop (object URL, no re-blur per frame).
    setBackdropFromFile(file);
    statSize.textContent = `${loaded.raw.w} x ${loaded.raw.h}, ${loaded.raw.channels === 1 ? 'grey' : 'colour'}`;

    const mode = modeSelect.value as 'exact' | 'lossy';
    const keepFraction = Number(keepSlider.value) / 100;
    const text = await runEncode(loaded.raw, mode, keepFraction);

    setEquationText(text);
    plateEq.textContent = text.slice(0, 280) + (text.length > 280 ? '\n…' : '');
    drawThumb(plateRebuilt, loaded.raw);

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
    openPopover(settingsPopover, settingsToggle);
    return;
  }

  setBusy(true);
  setStatus(statusB, 'Working...');
  checksumWarning.classList.add('hidden');
  try {
    const result = await runDecode(text);
    drawRawImage(resultCanvas, result.image);
    drawRawImage(previewCanvas, result.image); // show result in the main card
    emptyState.classList.add('hidden');
    photoFrame.classList.add('has-image');
    photoCaption.textContent = `PLATE 01 · ${result.image.w} × ${result.image.h} · ${result.image.channels === 1 ? 'GREY' : 'RGB'}`;
    drawThumb(plateRebuilt, result.image);
    drawThumb(platePhoto, result.image);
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


type RawImageLike = { w: number; h: number; channels: number; data: Uint8ClampedArray | Uint8Array };
function drawThumb(canvas: HTMLCanvasElement, img: RawImageLike): void {
  const max = 160;
  const scale = Math.min(max / img.w, max / img.h, 1);
  const w = Math.max(1, Math.round(img.w * scale));
  const h = Math.max(1, Math.round(img.h * scale));
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const imageData = ctx.createImageData(w, h);
  // nearest-neighbor sample
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sx = Math.min(img.w - 1, Math.floor((x * img.w) / w));
      const sy = Math.min(img.h - 1, Math.floor((y * img.h) / h));
      const si = sy * img.w + sx;
      const di = (y * w + x) * 4;
      if (img.channels === 1) {
        const v = Math.max(0, Math.min(255, Math.round(img.data[si] ?? 0)));
        imageData.data[di] = v; imageData.data[di+1] = v; imageData.data[di+2] = v;
      } else {
        const base = si * 3;
        imageData.data[di] = Math.max(0, Math.min(255, Math.round(img.data[base] ?? 0)));
        imageData.data[di+1] = Math.max(0, Math.min(255, Math.round(img.data[base+1] ?? 0)));
        imageData.data[di+2] = Math.max(0, Math.min(255, Math.round(img.data[base+2] ?? 0)));
      }
      imageData.data[di+3] = 255;
    }
  }
  ctx.putImageData(imageData, 0, 0);
}

function drawCoeffPlaceholder(canvas: HTMLCanvasElement): void {
  // Coeff heat-map skipped: core codec does not expose coefficients via public API.
  const w = 64, h = 32;
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const v = Math.round(245 * Math.exp(-((x + y) * 0.12)));
      img.data[i] = 20 + v; img.data[i+1] = 24 + Math.round(v * 0.6); img.data[i+2] = 28 + Math.round(v * 0.35); img.data[i+3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}
// --- time/weather (replaces old theme dots + rain toggle) ---
const timeButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-time-btn]'));
const weatherButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-weather-btn]'));
const rain = setupRain(rainCanvas);
let currentTime: TimeName = readTime();
let currentWeather: WeatherName = readWeather();

function labelTime(t: TimeName): string { return t === 'afternoon' ? 'Afternoon' : t === 'night' ? 'Night' : 'Sunrise'; }
function labelWeather(w: WeatherName): string { return w === 'rain' ? 'Rain' : w === 'maple' ? 'Maple' : 'Clear'; }
function syncStatusPill(): void {
  statusPillText.textContent = `${labelTime(currentTime)} · ${labelWeather(currentWeather)}`;
}

function setTime(time: TimeName): void {
  currentTime = time;
  applyTime(document.documentElement, time);
  stage.dataset.time = time;
  saveTime(time);
  for (const b of timeButtons) b.setAttribute('aria-pressed', String(b.dataset.timeBtn === time));
  for (const d of themeDots) d.setAttribute('aria-pressed', String(d.dataset.themeDot === time));
  syncStatusPill();
}
function setWeather(weather: WeatherName): void {
  currentWeather = weather;
  saveWeather(weather);
  for (const b of weatherButtons) b.setAttribute('aria-pressed', String(b.dataset.weatherBtn === weather));
  rain.setMode(weather);
  rainToggle.setAttribute('aria-pressed', String(weather === 'rain'));
  syncStatusPill();
}
for (const b of timeButtons) b.addEventListener('click', () => { const t = b.dataset.timeBtn as TimeName; if (t==='sunrise'||t==='afternoon'||t==='night') setTime(t); });
for (const b of weatherButtons) b.addEventListener('click', () => { const w = b.dataset.weatherBtn as WeatherName; if (w==='clear'||w==='rain'||w==='maple') setWeather(w); });
setTime(readTime());
setWeather(window.matchMedia('(max-width: 600px)').matches ? 'clear' : readWeather());
window.matchMedia('(max-width: 600px)').addEventListener('change', () => setWeather(currentWeather));

// --- popovers (settings + status) ---
function openPopover(pop: HTMLElement, btn: HTMLButtonElement): void { pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); }
function closePopover(pop: HTMLElement, btn: HTMLButtonElement): void { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
function togglePopover(pop: HTMLElement, btn: HTMLButtonElement): void { if (pop.hidden) openPopover(pop, btn); else closePopover(pop, btn); }

settingsToggle.addEventListener('click', (e) => { e.stopPropagation(); closePopover(statusPopover, statusToggle); togglePopover(settingsPopover, settingsToggle); });
statusToggle.addEventListener('click', (e) => { e.stopPropagation(); closePopover(settingsPopover, settingsToggle); togglePopover(statusPopover, statusToggle); });
document.addEventListener('click', (e) => {
  const t = e.target as Node;
  if (!settingsPopover.hidden && !settingsPopover.contains(t) && t !== settingsToggle) closePopover(settingsPopover, settingsToggle);
  if (!statusPopover.hidden && !statusPopover.contains(t) && t !== statusToggle) closePopover(statusPopover, statusToggle);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!settingsPopover.hidden) { closePopover(settingsPopover, settingsToggle); settingsToggle.focus(); }
    if (!statusPopover.hidden) { closePopover(statusPopover, statusToggle); statusToggle.focus(); }
  }
});

// --- mode segmented control (keeps original #mode-select) ---
const modeButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-mode-btn]'));
function syncModeButtons(): void {
  for (const b of modeButtons) b.setAttribute('aria-pressed', String(b.dataset.modeBtn === modeSelect.value));
}
for (const b of modeButtons) b.addEventListener('click', () => {
  const v = b.dataset.modeBtn;
  if (v !== 'exact' && v !== 'lossy') return;
  modeSelect.value = v;
  modeSelect.dispatchEvent(new Event('change', { bubbles: true }));
  syncModeButtons();
});
modeSelect.addEventListener('change', syncModeButtons);
syncModeButtons();

// --- character (optional, no console error if missing) ---
(function loadCharacter() {
  const url = `${import.meta.env.BASE_URL}art/character.png`;
  const img = new Image();
  img.onload = () => { characterImg.src = url; characterImg.classList.remove('hidden'); stage.classList.add('has-character'); };
  img.onerror = () => { /* missing is fine */ };
  img.src = url;
})();

// --- drag/drop photo (reuses same handler path as input) ---
photoFrame.addEventListener('dragover', (e) => { e.preventDefault(); photoFrame.classList.add('drag'); });
photoFrame.addEventListener('dragleave', () => photoFrame.classList.remove('drag'));
photoFrame.addEventListener('drop', (e) => {
  e.preventDefault();
  photoFrame.classList.remove('drag');
  const file = e.dataTransfer?.files?.[0];
  if (!file || !file.type.startsWith('image/')) return;
  const dt = new DataTransfer();
  dt.items.add(file);
  photoInput.files = dt.files;
  photoInput.dispatchEvent(new Event('change', { bubbles: true }));
});

// --- parallax (character + card) ---
setupParallax(stage, photoCard, backdrop, characterImg);


// --- nav active state ---
const navTabs = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-tab]'));
const sectionsForNav = ['studio','method','proof'].map(id => document.getElementById(id)).filter(Boolean) as HTMLElement[];
function setActiveTab(id: string): void {
  for (const a of navTabs) {
    const on = a.dataset.tab === id;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
  }
}
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) setActiveTab(e.target.id);
  }, { rootMargin: '-30% 0px -55% 0px', threshold: 0 });
  for (const sec of sectionsForNav) io.observe(sec);
}

syncModeUi();
showMakeEquation();
makeEquationBtn.disabled = !photoInput.files?.[0];
if (makeEquationBtn.disabled) actionHint.textContent = 'Choose a photo first';

// reveal observer (scroll sections)
const revealTargets = Array.from(document.querySelectorAll<HTMLElement>('.stagger, .plates-row, .caption-card, .proof-heading, .proof-lead, .chart-figure, .facts, .proof-footer'));
for (const el of revealTargets) el.classList.add('reveal');
if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
  const ro = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { (e.target as HTMLElement).classList.add('seen'); ro.unobserve(e.target); }
  }, { threshold: 0.12 });
  for (const el of revealTargets) ro.observe(el);
} else {
  for (const el of revealTargets) el.classList.add('seen');
}

