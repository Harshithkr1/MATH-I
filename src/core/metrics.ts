import type { RawImage } from './codec';

function checkSameShape(a: Uint8Array, b: Uint8Array): void {
  if (a.length !== b.length) {
    throw new Error('Images must have the same size');
  }
}

export function mae(a: Uint8Array, b: Uint8Array): number {
  checkSameShape(a, b);
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    sum += Math.abs(a[i] - b[i]);
  }
  return sum / a.length;
}

export function psnr(a: Uint8Array, b: Uint8Array): number {
  checkSameShape(a, b);
  let sumSq = 0;
  for (let i = 0; i < a.length; i += 1) {
    const diff = a[i] - b[i];
    sumSq += diff * diff;
  }
  if (sumSq === 0) return Infinity;
  const mse = sumSq / a.length;
  return 10 * Math.log10((255 * 255) / mse);
}

export function exactPixelPercent(a: RawImage, b: RawImage): number {
  if (a.w !== b.w || a.h !== b.h || a.channels !== b.channels) {
    throw new Error('Images must have the same size and channels');
  }
  const total = a.w * a.h;
  let same = 0;
  for (let p = 0; p < total; p += 1) {
    let equal = true;
    for (let c = 0; c < a.channels; c += 1) {
      if (a.data[p * a.channels + c] !== b.data[p * a.channels + c]) {
        equal = false;
        break;
      }
    }
    if (equal) same += 1;
  }
  return (same / total) * 100;
}
