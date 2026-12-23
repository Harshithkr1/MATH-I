import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { encode, decode } from '../core/codec';
import { decodeText, EqFormatError } from '../core/format';
import { exactPixelPercent, psnr } from '../core/metrics';
import { drawRawImage, loadImage } from './image-io';
import { equationFilename, getPlatform } from './platform';
import type { WorkerRequest, WorkerResponse } from './worker';
import WorkerCtor from './worker?worker&inline';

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
  <h1>EqImage</h1>
  <p class="lead">Turn a photo into an equation, and the equation back into a photo. Everything stays on this device.</p>

  <section class="card how-it-works" aria-labelledby="how-title">
    <h2 id="how-title">How it works</h2>
    <p>EqImage resizes your photo on your device and turns its pixels into DCT cosine-wave terms, written as plain text (an EQ1 equation). In Exact mode it checks the result by decoding it back and only keeps an equation that rebuilds the same pixels. In Lossy mode it keeps fewer terms for shorter text, then rebuilds the photo from those terms.</p>
  </section>

  <div class="layout">
    <section class="card" aria-labelledby="card-a-title">
      <h2 id="card-a-title">Photo to equation</h2>

      <div class="field">
        <label for="photo-input">Photo</label>
        <input id="photo-input" type="file" accept="image/*">
      </div>

      <div class="row">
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
        <div class="field">
          <label for="mode-select">Mode</label>
          <select id="mode-select">
            <option value="exact" selected>Exact</option>
            <option value="lossy">Lossy</option>
          </select>
        </div>
      </div>

      <div class="field hidden" id="keep-field">
        <label for="keep-slider">Share of terms kept: <span id="keep-value">20</span>%</label>
        <input id="keep-slider" type="range" min="1" max="100" value="20">
      </div>

      <div class="actions">
        <button id="make-equation" class="primary" type="button">Make equation</button>
        <button id="use-equation" type="button">Use this equation</button>
      </div>
      <div class="actions">
        <button id="copy-equation" type="button">Copy equation</button>
        <button id="download-equation" type="button">Download equation (.txt)</button>
      </div>

      <p id="status-a" class="status" aria-live="polite"></p>

      <div class="preview-wrap">
        <p><strong>Resized picture preview</strong></p>
        <canvas id="preview-canvas" width="1" height="1" aria-label="Resized picture preview"></canvas>
      </div>

      <ul class="stats" id="stats-a">
        <li>Working size: <span id="stat-size">-</span></li>
        <li>Characters: <span id="stat-chars">-</span></li>
        <li>Verified exact: <span id="stat-exact">-</span></li>
        <li>PSNR: <span id="stat-psnr">-</span></li>
        <li>Exact pixels: <span id="stat-pixels">-</span></li>
      </ul>

      <p class="note">Exact means an exact copy of the resized picture, not of the original file.</p>
    </section>

    <section class="card" aria-labelledby="card-b-title">
      <h2 id="card-b-title">Equation to photo</h2>

      <div class="field">
        <label for="equation-text">Equation text</label>
        <textarea id="equation-text" spellcheck="false" placeholder="Paste an EQ1 equation here"></textarea>
        <p id="text-note" class="note hidden"></p>
      </div>

      <div class="actions">
        <button id="make-photo" class="primary" type="button">Make photo</button>
        <button id="clear-equation" type="button">Clear</button>
        <button id="load-equation" type="button">Load equation file</button>
      </div>

      <p id="status-b" class="status" aria-live="polite"></p>
      <p id="checksum-warning" class="warning hidden">The equation text was changed or cut off.</p>

      <div class="preview-wrap">
        <p><strong>Photo from equation</strong></p>
        <canvas id="result-canvas" width="1" height="1" aria-label="Photo made from equation"></canvas>
        <div class="actions">
          <button id="download-photo" type="button">Download photo (PNG)</button>
        </div>
      </div>
    </section>
  </div>

  <footer class="footer">
    <p>All processing happens on your device. Photos and equations never leave it.</p>
  </footer>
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

let fullEquationText = '';
let previewMode = false; // textarea shows a truncated preview of fullEquationText
let lastDecodedSize: { w: number; h: number } | null = null;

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
}

modeSelect.addEventListener('change', syncModeUi);
keepSlider.addEventListener('input', () => {
  keepValue.textContent = keepSlider.value;
});

equationText.addEventListener('input', () => {
  if (!previewMode) {
    // Keep huge pastes out of the textarea.
    if (equationText.value.length > MAX_TEXTAREA) setEquationText(equationText.value);
    else fullEquationText = equationText.value;
  }
});

clearEquationBtn.addEventListener('click', clearEquation);

makeEquationBtn.addEventListener('click', async () => {
  const file = photoInput.files?.[0];
  if (!file) {
    setStatus(statusA, 'Choose a photo first.', true);
    return;
  }

  setBusy(true);
  setStatus(statusA, 'Working...');
  try {
    const maxSide = Number(sizeSelect.value);
    const color = colorSelect.value as 'color' | 'grey';
    const loaded = await loadImage(file, maxSide, color);
    drawRawImage(previewCanvas, loaded.raw);
    statSize.textContent = `${loaded.raw.w} x ${loaded.raw.h}, ${loaded.raw.channels === 1 ? 'grey' : 'colour'}`;

    const mode = modeSelect.value as 'exact' | 'lossy';
    const keepFraction = Number(keepSlider.value) / 100;
    const text = await runEncode(loaded.raw, mode, keepFraction);

    setEquationText(text);
    statChars.textContent = text.length.toLocaleString();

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
  setStatus(statusB, 'Equation copied into the box below. Press "Make photo".');
  checksumWarning.classList.add('hidden');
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
    // Use the real encoded size when we can parse it.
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
    setStatus(statusB, 'Paste or insert an equation first.', true);
    return;
  }

  setBusy(true);
  setStatus(statusB, 'Working...');
  checksumWarning.classList.add('hidden');
  try {
    const result = await runDecode(text);
    drawRawImage(resultCanvas, result.image);
    lastDecodedSize = { w: result.image.w, h: result.image.h };
    checksumWarning.classList.toggle('hidden', result.checksumOk);
    setStatus(statusB, result.checksumOk ? 'Photo ready.' : 'Photo ready, but the checksum did not match.');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const isFormat = error instanceof EqFormatError || (error instanceof Error && error.name === 'EqFormatError');
    setStatus(statusB, isFormat ? `Equation error: ${message}` : `Could not make photo: ${message}`, true);
  } finally {
    setBusy(false);
  }
});

syncModeUi();
