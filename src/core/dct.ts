const basisCache = new Map<number, Float64Array>();

function checkSize(w: number, h: number): void {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) {
    throw new Error('width and height must be positive integers');
  }
}

// Basis rows already include the orthonormal scale: sqrt(1/n) at k=0, sqrt(2/n) otherwise.
function basis(n: number): Float64Array {
  const cached = basisCache.get(n);
  if (cached) return cached;

  const table = new Float64Array(n * n);
  for (let k = 0; k < n; k += 1) {
    const scale = k === 0 ? 1 / Math.sqrt(n) : Math.sqrt(2 / n);
    for (let x = 0; x < n; x += 1) {
      table[k * n + x] = scale * Math.cos(((2 * x + 1) * k * Math.PI) / (2 * n));
    }
  }
  basisCache.set(n, table);
  return table;
}

export function forward2D(pixels: Float64Array, w: number, h: number): Float64Array {
  checkSize(w, h);
  const bx = basis(w);
  const by = basis(h);
  const rows = new Float64Array(w * h);
  const coefs = new Float64Array(w * h);

  for (let y = 0; y < h; y += 1) {
    for (let u = 0; u < w; u += 1) {
      let sum = 0;
      for (let x = 0; x < w; x += 1) {
        sum += pixels[y * w + x] * bx[u * w + x];
      }
      rows[y * w + u] = sum;
    }
  }

  for (let v = 0; v < h; v += 1) {
    for (let u = 0; u < w; u += 1) {
      let sum = 0;
      for (let y = 0; y < h; y += 1) {
        sum += rows[y * w + u] * by[v * h + y];
      }
      coefs[v * w + u] = sum;
    }
  }

  return coefs;
}

export function inverse2D(coefs: Float64Array, w: number, h: number): Float64Array {
  checkSize(w, h);
  const bx = basis(w);
  const by = basis(h);
  const rows = new Float64Array(w * h);
  const pixels = new Float64Array(w * h);

  for (let v = 0; v < h; v += 1) {
    for (let x = 0; x < w; x += 1) {
      let sum = 0;
      for (let u = 0; u < w; u += 1) {
        sum += coefs[v * w + u] * bx[u * w + x];
      }
      rows[v * w + x] = sum;
    }
  }

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let sum = 0;
      for (let v = 0; v < h; v += 1) {
        sum += rows[v * w + x] * by[v * h + y];
      }
      pixels[y * w + x] = sum;
    }
  }

  return pixels;
}

export function diagonalOrder(w: number, h: number): number[] {
  checkSize(w, h);
  return Array.from({ length: w * h }, (_, i) => i).sort((a, b) => {
    const ua = a % w;
    const ub = b % w;
    const diagonalA = ua + Math.floor(a / w);
    const diagonalB = ub + Math.floor(b / w);
    return diagonalA - diagonalB || ua - ub;
  });
}
