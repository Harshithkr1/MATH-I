export interface Platform {
  saveText(filename: string, text: string): Promise<void>;
  savePng(filename: string, blob: Blob): Promise<void>;
  copyText(text: string): Promise<void>;
  pickTextFile(): Promise<string | null>;
}

export function equationFilename(w: number, h: number, mode: 'exact' | 'lossy'): string {
  return `eqimg-${w}x${h}-${mode}.txt`;
}

function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.append(a);
  a.click();
  a.remove();
  // Revoke after the click has been handed off to the browser.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

async function copyTextFallback(text: string): Promise<void> {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.append(ta);
  ta.select();
  const ok = document.execCommand('copy');
  ta.remove();
  if (!ok) throw new Error('Copy failed');
}

const browserPlatform: Platform = {
  async saveText(filename, text) {
    downloadBlob(filename, new Blob([text], { type: 'text/plain;charset=utf-8' }));
  },

  async savePng(filename, blob) {
    downloadBlob(filename, blob);
  },

  async copyText(text) {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return;
      } catch {
        // Fall through to the legacy path (e.g. non-secure context).
      }
    }
    await copyTextFallback(text);
  },

  pickTextFile() {
    return new Promise<string | null>((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.txt,text/plain';
      input.style.display = 'none';

      const cleanup = (): void => {
        input.remove();
        window.removeEventListener('focus', onFocus);
      };

      // When the picker closes with no selection, browsers fire focus but no change.
      const onFocus = (): void => {
        setTimeout(() => {
          if (!input.files || input.files.length === 0) {
            cleanup();
            resolve(null);
          }
        }, 300);
      };

      input.addEventListener('change', async () => {
        const file = input.files?.[0] ?? null;
        cleanup();
        if (!file) {
          resolve(null);
          return;
        }
        resolve(await file.text());
      });

      document.body.append(input);
      window.addEventListener('focus', onFocus, { once: true });
      input.click();
    });
  },
};

export function getPlatform(): Platform {
  return browserPlatform;
}
