import { describe, expect, it } from 'vitest';
import { forwardDct, inverseDct, type Matrix } from './dct';

function makeMatrix(
  width: number,
  height: number,
  fill: (x: number, y: number) => number,
): Matrix {
  const values = new Float64Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      values[y * width + x] = fill(x, y);
    }
  }
  return { width, height, values };
}

describe('2D DCT', () => {
  it('puts a constant image entirely in the DC coefficient', () => {
    const image = makeMatrix(8, 8, () => 100);

    const dct = forwardDct(image);

    expect(dct.values[0]).toBeCloseTo(800, 6);
    for (let i = 1; i < dct.values.length; i += 1) {
      expect(Math.abs(dct.values[i])).toBeLessThan(1e-9);
    }
  });

  it('reconstructs every pixel after a forward and inverse pass', () => {
    const image = makeMatrix(8, 8, (x, y) => (x * 31 + y * 17 + (x ^ y)) % 256);

    const restored = inverseDct(forwardDct(image));

    expect(restored.width).toBe(image.width);
    expect(restored.height).toBe(image.height);
    for (let i = 0; i < image.values.length; i += 1) {
      expect(restored.values[i]).toBeCloseTo(image.values[i], 6);
    }
  });

  it('rejects an image with no pixels', () => {
    expect(() => forwardDct(makeMatrix(0, 0, () => 0))).toThrow('positive integers');
  });
});
