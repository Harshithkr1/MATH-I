import { diagonalOrder } from './dct';

export interface EqHeader {
  w: number;
  h: number;
  channels: number;
  decimals: number;
}

export interface DecodedEq {
  header: EqHeader;
  coefs: Float64Array[];
  checksumOk: boolean;
}

export class EqFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EqFormatError';
  }
}

function validateHeader(header: EqHeader): void {
  if (
    !Number.isInteger(header.w) ||
    !Number.isInteger(header.h) ||
    header.w < 1 ||
    header.h < 1 ||
    header.w > 4096 ||
    header.h > 4096
  ) {
    throw new EqFormatError('Width and height must be between 1 and 4096');
  }
  if (header.channels !== 1 && header.channels !== 3) {
    throw new EqFormatError('Channels must be 1 or 3');
  }
  if (!Number.isInteger(header.decimals) || header.decimals < 0 || header.decimals > 4) {
    throw new EqFormatError('Decimals must be between 0 and 4');
  }
}

function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function checksumHex(text: string): string {
  return fnv1a(text).toString(16).padStart(8, '0');
}

function quantize(coef: number, factor: number): number {
  const value = Math.round(coef * factor);
  return value === 0 ? 0 : value; // Math.round can produce -0
}

function encodeLine(values: number[]): string {
  const tokens: string[] = [];
  let zeros = 0;
  const flushZeros = (): void => {
    if (zeros === 1) tokens.push('0');
    else if (zeros > 1) tokens.push(`z${zeros}`);
    zeros = 0;
  };
  for (const value of values) {
    if (value === 0) {
      zeros += 1;
      continue;
    }
    flushZeros();
    tokens.push(String(value));
  }
  flushZeros();
  return tokens.join(' ');
}

function parseInteger(token: string, label: string): number {
  if (!/^-?\d+$/.test(token)) {
    throw new EqFormatError(`${label} is not numeric: ${token}`);
  }
  return Number(token);
}

function expandLine(line: string, maxValues: number): number[] {
  const values: number[] = [];
  for (const token of line.split(/\s+/)) {
    if (/^-?\d+$/.test(token)) {
      values.push(Number(token));
      continue;
    }
    const run = /^z(\d+)$/.exec(token);
    if (run) {
      const count = Number(run[1]);
      if (count > maxValues) {
        throw new EqFormatError('Wrong coefficient count; text is probably cut off');
      }
      for (let i = 0; i < count; i += 1) values.push(0);
      continue;
    }
    throw new EqFormatError(`Non-numeric token: ${token}`);
  }
  return values;
}

export function encodeText(header: EqHeader, coefs: Float64Array[]): string {
  validateHeader(header);
  if (coefs.length !== header.channels) {
    throw new EqFormatError(`Expected ${header.channels} channel(s), got ${coefs.length}`);
  }

  const factor = 10 ** header.decimals;
  const order = diagonalOrder(header.w, header.h);
  const lines = [`EQ1 dct ${header.w} ${header.h} ${header.channels} ${header.decimals}`];

  for (let c = 0; c < header.channels; c += 1) {
    const channel = coefs[c];
    if (channel.length !== header.w * header.h) {
      throw new EqFormatError('Wrong coefficient count; text is probably cut off');
    }
    const values = order.map((i) => quantize(channel[i], factor));
    lines.push(encodeLine(values));
  }

  const body = lines.map((line) => `${line}\n`).join('');
  return `${body}#${checksumHex(body)}\n`;
}

export function decodeText(text: string): DecodedEq {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0) {
    throw new EqFormatError('Missing EQ1 header');
  }

  const headerLine = lines[0];
  const parts = headerLine.split(/\s+/);
  if (parts[0] !== 'EQ1' || parts[1] !== 'dct') {
    throw new EqFormatError(`Unknown header: ${headerLine}`);
  }
  if (parts.length !== 6) {
    throw new EqFormatError('Malformed EQ1 header');
  }

  const header: EqHeader = {
    w: parseInteger(parts[2], 'Width'),
    h: parseInteger(parts[3], 'Height'),
    channels: parseInteger(parts[4], 'Channels'),
    decimals: parseInteger(parts[5], 'Decimals'),
  };
  validateHeader(header);

  const checksumLine = lines[lines.length - 1];
  if (!/^#[0-9a-f]{8}$/.test(checksumLine)) {
    throw new EqFormatError('Missing checksum line');
  }
  const dataLines = lines.slice(1, -1);
  if (dataLines.length !== header.channels) {
    throw new EqFormatError(`Expected ${header.channels} channel line(s); text is probably cut off`);
  }

  const order = diagonalOrder(header.w, header.h);
  const expected = header.w * header.h;
  const factor = 10 ** header.decimals;
  const coefs = dataLines.map((line) => {
    const values = expandLine(line, expected);
    if (values.length !== expected) {
      throw new EqFormatError('Wrong coefficient count; text is probably cut off');
    }
    const channel = new Float64Array(expected);
    for (let i = 0; i < order.length; i += 1) {
      channel[order[i]] = values[i] / factor;
    }
    return channel;
  });

  const body = [headerLine, ...dataLines].map((line) => `${line}\n`).join('');
  return { header, coefs, checksumOk: checksumHex(body) === checksumLine.slice(1) };
}
