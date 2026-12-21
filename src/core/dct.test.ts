import { describe, expect, it } from 'vitest';
import { diagonalOrder, forward2D, inverse2D } from './dct';

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function randomImage(w: number, h: number, seed: number): Float64Array {
  const next = seededRandom(seed);
  const pixels = new Float64Array(w * h);
  for (let i = 0; i < pixels.length; i += 1) {
    pixels[i] = next() * 2 - 1;
  }
  return pixels;
}

function energy(values: Float64Array): number {
  let total = 0;
  for (const value of values) {
    total += value * value;
  }
  return total;
}

describe('2D DCT', () => {
  it('puts a constant image entirely in the DC coefficient', () => {
    const coefs = forward2D(new Float64Array(64).fill(100), 8, 8);

    expect(coefs[0]).toBeCloseTo(800, 9);
    for (let i = 1; i < coefs.length; i += 1) {
      expect(Math.abs(coefs[i])).toBeLessThan(1e-9);
    }
  });

  it('reconstructs a deterministic pattern after a forward and inverse pass', () => {
    const w = 8;
    const h = 8;
    const pixels = new Float64Array(w * h);
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        pixels[y * w + x] = (x * 31 + y * 17 + (x ^ y)) % 256;
      }
    }

    const restored = inverse2D(forward2D(pixels, w, h), w, h);

    for (let i = 0; i < pixels.length; i += 1) {
      expect(restored[i]).toBeCloseTo(pixels[i], 9);
    }
  });

  it('rejects an image with no pixels', () => {
    expect(() => forward2D(new Float64Array(0), 0, 0)).toThrow('positive integers');
  });

  for (const [w, h] of [
    [1, 1],
    [1, 7],
    [7, 1],
    [5, 7],
    [8, 8],
    [33, 17],
    [64, 64],
  ]) {
    it(`round-trips a ${w}x${h} image within 1e-9`, () => {
      const pixels = randomImage(w, h, w * 100 + h);

      const restored = inverse2D(forward2D(pixels, w, h), w, h);

      for (let i = 0; i < pixels.length; i += 1) {
        expect(Math.abs(restored[i] - pixels[i])).toBeLessThan(1e-9);
      }
    });
  }

  it('preserves energy within a relative error of 1e-9', () => {
    const w = 33;
    const h = 17;
    const pixels = randomImage(w, h, 12345);

    const coefs = forward2D(pixels, w, h);

    const before = energy(pixels);
    expect(Math.abs(energy(coefs) - before) / before).toBeLessThan(1e-9);
  });

  it('orders diagonal indices by u+v, then by u', () => {
    expect(diagonalOrder(3, 2)).toEqual([0, 3, 1, 4, 2, 5]);

    const order = diagonalOrder(7, 5);
    expect([...order].sort((a, b) => a - b)).toEqual(
      Array.from({ length: 35 }, (_, i) => i),
    );
  });

  it('transforms a 256x256 image in under 2000 ms', () => {
    const w = 256;
    const h = 256;
    const pixels = randomImage(w, h, 99);

    const start = performance.now();
    const restored = inverse2D(forward2D(pixels, w, h), w, h);
    const elapsed = performance.now() - start;
    console.log(`256x256 forward+inverse: ${elapsed.toFixed(1)} ms`);

    expect(elapsed).toBeLessThan(2000);
    expect(Math.abs(restored[0] - pixels[0])).toBeLessThan(1e-9);
  });
});
