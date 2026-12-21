export interface Matrix {
  readonly width: number;
  readonly height: number;
  readonly values: Float64Array;
}

function checkSize(width: number, height: number): void {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0
  ) {
    throw new Error('width and height must be positive integers');
  }
}

function cosineTable(size: number): Float64Array {
  const table = new Float64Array(size * size);
  for (let k = 0; k < size; k += 1) {
    for (let n = 0; n < size; n += 1) {
      table[k * size + n] = Math.cos(((2 * n + 1) * k * Math.PI) / (2 * size));
    }
  }
  return table;
}

// Orthonormal scaling on both passes makes the inverse match the source up to float rounding.
function scale(k: number, size: number): number {
  return k === 0 ? 1 / Math.sqrt(size) : Math.sqrt(2 / size);
}

export function forwardDct(input: Matrix): Matrix {
  checkSize(input.width, input.height);
  const { width, height, values: pixels } = input;
  const cosX = cosineTable(width);
  const cosY = cosineTable(height);
  const values = new Float64Array(width * height);

  for (let v = 0; v < height; v += 1) {
    for (let u = 0; u < width; u += 1) {
      let sum = 0;
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          sum += pixels[y * width + x] * cosX[u * width + x] * cosY[v * height + y];
        }
      }
      values[v * width + u] = sum * scale(u, width) * scale(v, height);
    }
  }

  return { width, height, values };
}

export function inverseDct(coefficients: Matrix): Matrix {
  checkSize(coefficients.width, coefficients.height);
  const { width, height, values: terms } = coefficients;
  const cosX = cosineTable(width);
  const cosY = cosineTable(height);
  const values = new Float64Array(width * height);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let sum = 0;
      for (let v = 0; v < height; v += 1) {
        for (let u = 0; u < width; u += 1) {
          const weight = scale(u, width) * scale(v, height);
          sum += terms[v * width + u] * cosX[u * width + x] * cosY[v * height + y] * weight;
        }
      }
      values[y * width + x] = sum;
    }
  }

  return { width, height, values };
}
