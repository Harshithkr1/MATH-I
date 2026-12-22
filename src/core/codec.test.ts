import { describe, expect, it } from 'vitest';
import { decode, encode, type RawImage } from './codec';
import { exactPixelPercent, mae, psnr } from './metrics';

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function randomImage(w: number, h: number, channels: 1 | 3, seed: number): RawImage {
  const next = seededRandom(seed);
  const data = new Uint8Array(w * h * channels);
  for (let i = 0; i < data.length; i += 1) {
    data[i] = Math.floor(next() * 256);
  }
  return { w, h, channels, data };
}

function constantImage(w: number, h: number, channels: 1 | 3, value: number): RawImage {
  return { w, h, channels, data: new Uint8Array(w * h * channels).fill(value) };
}

function checkerboard(w: number, h: number, channels: 1 | 3): RawImage {
  const data = new Uint8Array(w * h * channels);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const value = (x + y) % 2 === 0 ? 0 : 255;
      for (let c = 0; c < channels; c += 1) {
        data[(y * w + x) * channels + c] = value;
      }
    }
  }
  return { w, h, channels, data };
}

function gradient(w: number, h: number, channels: 1 | 3): RawImage {
  const total = w * h;
  const data = new Uint8Array(total * channels);
  for (let i = 0; i < total; i += 1) {
    const value = Math.round((i / Math.max(1, total - 1)) * 255);
    for (let c = 0; c < channels; c += 1) {
      data[i * channels + c] = value;
    }
  }
  return { w, h, channels, data };
}

function gradientPlusNoise(w: number, h: number): RawImage {
  const next = seededRandom(2026);
  const total = w * h;
  const data = new Uint8Array(total);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const base = ((x / Math.max(1, w - 1)) + (y / Math.max(1, h - 1))) * 127.5;
      const noise = (next() - 0.5) * 40;
      data[y * w + x] = Math.round(Math.min(255, Math.max(0, base + noise)));
    }
  }
  return { w, h, channels: 1, data };
}

function assertByteIdentical(actual: RawImage, expected: RawImage): void {
  expect(actual.w).toBe(expected.w);
  expect(actual.h).toBe(expected.h);
  expect(actual.channels).toBe(expected.channels);
  expect(Array.from(actual.data)).toEqual(Array.from(expected.data));
}

describe('exact codec', () => {
  const sizes: Array<[number, number]> = [
    [1, 1],
    [1, 9],
    [9, 1],
    [7, 5],
    [33, 17],
    [64, 64],
  ];

  for (const channels of [1, 3] as const) {
    for (const [w, h] of sizes) {
      it(`round-trips random noise ${w}x${h} with ${channels} channel(s) byte-identically`, () => {
        const image = randomImage(w, h, channels, w * 1000 + h * 10 + channels);
        assertByteIdentical(decode(encode(image, { mode: 'exact' })), image);
      });
    }

    it(`round-trips constant 0 with ${channels} channel(s)`, () => {
      const image = constantImage(7, 5, channels, 0);
      assertByteIdentical(decode(encode(image, { mode: 'exact' })), image);
    });

    it(`round-trips constant 255 with ${channels} channel(s)`, () => {
      const image = constantImage(7, 5, channels, 255);
      assertByteIdentical(decode(encode(image, { mode: 'exact' })), image);
    });

    it(`round-trips a checkerboard with ${channels} channel(s)`, () => {
      const image = checkerboard(8, 8, channels);
      assertByteIdentical(decode(encode(image, { mode: 'exact' })), image);
    });

    it(`round-trips a gradient with ${channels} channel(s)`, () => {
      const image = gradient(16, 9, channels);
      assertByteIdentical(decode(encode(image, { mode: 'exact' })), image);
    });
  }

  it('decodes CRLF-converted exact text', () => {
    const image = randomImage(9, 7, 3, 77);
    const text = encode(image, { mode: 'exact' }).replace(/\n/g, '\r\n');
    assertByteIdentical(decode(text), image);
  });
});

describe('lossy codec', () => {
  it('gives non-decreasing PSNR for keepFraction 0.05, 0.2, 0.5, 1.0', () => {
    const image = gradientPlusNoise(32, 32);
    const fractions = [0.05, 0.2, 0.5, 1.0];
    const psnrs = fractions.map((keepFraction) =>
      psnr(image.data, decode(encode(image, { mode: 'lossy', keepFraction })).data),
    );
    for (let i = 1; i < psnrs.length; i += 1) {
      expect(psnrs[i]).toBeGreaterThanOrEqual(psnrs[i - 1]);
    }
  });

  it('gives at least 99.9% exact pixels at keepFraction 1.0', () => {
    const image = gradientPlusNoise(32, 32);
    const restored = decode(encode(image, { mode: 'lossy', keepFraction: 1.0 }));
    expect(exactPixelPercent(image, restored)).toBeGreaterThanOrEqual(99.9);
  });

  it('rejects invalid keepFraction values', () => {
    const image = randomImage(4, 4, 1, 1);
    expect(() => encode(image, { mode: 'lossy', keepFraction: 0 })).toThrow();
    expect(() => encode(image, { mode: 'lossy', keepFraction: -1 })).toThrow();
    expect(() => encode(image, { mode: 'lossy', keepFraction: 1.5 })).toThrow();
  });
});

describe('metrics', () => {
  it('reports identical images as MAE 0, PSNR Infinity, 100% exact', () => {
    const a = randomImage(5, 4, 3, 9);
    expect(mae(a.data, a.data)).toBe(0);
    expect(psnr(a.data, a.data)).toBe(Infinity);
    expect(exactPixelPercent(a, a)).toBe(100);
  });

  it('throws on mismatched sizes or channels', () => {
    const a = randomImage(2, 2, 1, 1);
    const b = randomImage(2, 2, 3, 2);
    expect(() => mae(a.data, b.data)).toThrow();
    expect(() => exactPixelPercent(a, b)).toThrow();
  });
});
