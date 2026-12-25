import type { RawImage } from '../core/codec';

export function isImageFile(file: Pick<File, 'type'> | null | undefined): boolean {
  if (!file) return false;
  // Browsers can leave type empty for files dragged from some apps; let decode decide.
  return file.type === '' || file.type.startsWith('image/');
}

export interface LoadedImage {
  raw: RawImage;
  // ImageData for preview drawing (same pixels as raw).
  preview: ImageData;
}

function clampSize(width: number, height: number, maxSide: number): { w: number; h: number } {
  const longest = Math.max(width, height);
  const scale = longest > maxSide ? maxSide / longest : 1;
  return {
    w: Math.max(1, Math.round(width * scale)),
    h: Math.max(1, Math.round(height * scale)),
  };
}

export async function loadImage(
  file: File,
  maxSide: number,
  color: 'color' | 'grey',
): Promise<LoadedImage> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const { w, h } = clampSize(bitmap.width, bitmap.height, maxSide);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not get a 2D canvas context');

    // White background flattens transparency before we read pixels.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);

    const imageData = ctx.getImageData(0, 0, w, h);
    const channels: 1 | 3 = color === 'grey' ? 1 : 3;
    const data = new Uint8Array(w * h * channels);

    for (let i = 0; i < w * h; i += 1) {
      const r = imageData.data[i * 4];
      const g = imageData.data[i * 4 + 1];
      const b = imageData.data[i * 4 + 2];
      if (channels === 1) {
        const grey = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
        data[i] = grey;
        imageData.data[i * 4] = grey;
        imageData.data[i * 4 + 1] = grey;
        imageData.data[i * 4 + 2] = grey;
      } else {
        data[i * 3] = r;
        data[i * 3 + 1] = g;
        data[i * 3 + 2] = b;
      }
      imageData.data[i * 4 + 3] = 255;
    }

    return { raw: { w, h, channels, data }, preview: imageData };
  } finally {
    bitmap.close();
  }
}

export function drawRawImage(canvas: HTMLCanvasElement, image: RawImage): void {
  canvas.width = image.w;
  canvas.height = image.h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not get a 2D canvas context');
  const rgba = new Uint8ClampedArray(image.w * image.h * 4);
  for (let i = 0; i < image.w * image.h; i += 1) {
    const r = image.data[i * image.channels];
    const g = image.channels === 1 ? r : image.data[i * 3 + 1];
    const b = image.channels === 1 ? r : image.data[i * 3 + 2];
    rgba[i * 4] = r;
    rgba[i * 4 + 1] = g;
    rgba[i * 4 + 2] = b;
    rgba[i * 4 + 3] = 255;
  }
  ctx.putImageData(new ImageData(rgba, image.w, image.h), 0, 0);
}
