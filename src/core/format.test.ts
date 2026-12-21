import { describe, expect, it } from 'vitest';
import { decodeText, encodeText, EqFormatError } from './format';

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('EQ1 text format', () => {
  for (const decimals of [0, 1, 2, 3, 4]) {
    it(`round-trips random coefficients with ${decimals} decimals`, () => {
      const header = { w: 5, h: 3, channels: 3, decimals };
      const next = seededRandom(100 + decimals);
      const coefs = Array.from({ length: 3 }, () =>
        Float64Array.from({ length: 15 }, () => next() * 20 - 10),
      );

      const decoded = decodeText(encodeText(header, coefs));

      expect(decoded.checksumOk).toBe(true);
      expect(decoded.header).toEqual(header);
      const tolerance = 0.5 * 10 ** -decimals + 1e-12;
      for (let c = 0; c < 3; c += 1) {
        for (let i = 0; i < 15; i += 1) {
          expect(Math.abs(decoded.coefs[c][i] - coefs[c][i])).toBeLessThanOrEqual(tolerance);
        }
      }
    });
  }

  it('encodes zero runs, single zeros and trailing zeros', () => {
    const header = { w: 5, h: 1, channels: 1, decimals: 0 };
    const cases: Array<[number[], string]> = [
      [[0, 0, 0, 0, 0], 'z5'],
      [[1, 2, 3, 4, 5], '1 2 3 4 5'],
      [[1, 0, 2, 0, 3], '1 0 2 0 3'],
      [[1, 0, 2, 3, 4], '1 0 2 3 4'],
      [[1, 2, 3, 0, 0], '1 2 3 z2'],
    ];

    for (const [values, expected] of cases) {
      const line = encodeText(header, [Float64Array.from(values)]).split('\n')[1];
      expect(line).toBe(expected);
    }
  });

  it('tolerates CRLF, surrounding whitespace and blank lines', () => {
    const header = { w: 5, h: 1, channels: 1, decimals: 2 };
    const coefs = [Float64Array.from([0.01, 0, 0, 1.23, -0.5])];
    const text = `\n  ${encodeText(header, coefs).replace(/\n/g, '\r\n')}  \n\n`;

    const decoded = decodeText(text);

    expect(decoded.checksumOk).toBe(true);
    for (let i = 0; i < 5; i += 1) {
      expect(decoded.coefs[0][i]).toBeCloseTo(coefs[0][i], 10);
    }
  });

  it('throws when the coefficient line is cut off', () => {
    const header = { w: 5, h: 1, channels: 1, decimals: 0 };
    const lines = encodeText(header, [Float64Array.from([12, 3, 4, 5, 6])]).split('\n');
    lines[1] = '12 3 4';
    const cut = lines.join('\n');

    expect(() => decodeText(cut)).toThrow(EqFormatError);
    expect(() => decodeText(cut)).toThrow(/probably cut off/i);
  });

  it('reports a bad checksum without throwing', () => {
    const header = { w: 5, h: 1, channels: 1, decimals: 0 };
    const lines = encodeText(header, [Float64Array.from([12, 3, 4, 5, 6])]).split('\n');
    lines[1] = '13 3 4 5 6';

    const decoded = decodeText(lines.join('\n'));

    expect(decoded.checksumOk).toBe(false);
    expect(decoded.coefs[0][0]).toBe(13);
  });

  it('throws on an unknown header', () => {
    const text = 'BAD dct 5 1 1 0\n1 2 3 4 5\n#00000000\n';

    expect(() => decodeText(text)).toThrow(EqFormatError);
    expect(() => decodeText(text)).toThrow(/header/i);
  });

  it('throws when the checksum line is missing', () => {
    const header = { w: 5, h: 1, channels: 1, decimals: 0 };
    const lines = encodeText(header, [Float64Array.from([12, 3, 4, 5, 6])]).trimEnd().split('\n');

    expect(() => decodeText(lines.slice(0, -1).join('\n'))).toThrow(/checksum line/i);
  });

  it('rejects invalid header values and non-numeric tokens', () => {
    const valid = 'EQ1 dct 5 1 1 0\n1 2 3 4 5\n#00000000\n';

    expect(() => decodeText('EQ1 dct 0 1 1 0\n1\n#00000000\n')).toThrow(/width|height/i);
    expect(() => decodeText('EQ1 dct 5 1 2 0\n1\n#00000000\n')).toThrow(/channels/i);
    expect(() => decodeText('EQ1 dct 5 1 1 5\n1\n#00000000\n')).toThrow(/decimals/i);
    expect(() => decodeText(valid.replace('1 2 3 4 5', '1 x 3 4 5'))).toThrow(/numeric/i);
  });
});
