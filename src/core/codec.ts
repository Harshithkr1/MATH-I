import { forward2D, inverse2D } from './dct';
import { decodeText, encodeText } from './format';

export interface RawImage {
  w: number;
  h: number;
  channels: 1 | 3;
  data: Uint8Array;
}

type EncodeOptions = { mode: 'exact' } | { mode: 'lossy'; keepFraction: number };

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function toChannels(img: RawImage): Float64Array[] {
  const channels = Array.from({ length: img.channels }, () => new Float64Array(img.w * img.h));
  for (let i = 0; i < img.w * img.h; i += 1) {
    for (let c = 0; c < img.channels; c += 1) {
      channels[c][i] = img.data[i * img.channels + c];
    }
  }
  return channels;
}

function fromChannels(w: number, h: number, channels: Float64Array[]): RawImage {
  const outChannels = channels.length as 1 | 3;
  const data = new Uint8Array(w * h * outChannels);
  for (let i = 0; i < w * h; i += 1) {
    for (let c = 0; c < outChannels; c += 1) {
      data[i * outChannels + c] = clampByte(channels[c][i]);
    }
  }
  return { w, h, channels: outChannels, data };
}

function keepLargest(coefs: Float64Array, keepFraction: number): Float64Array {
  if (!(keepFraction > 0 && keepFraction <= 1)) {
    throw new Error('keepFraction must be > 0 and <= 1');
  }
  const keep = Math.max(1, Math.floor(coefs.length * keepFraction));
  if (keep >= coefs.length) return coefs;
  const cutoff = Array.from(coefs, Math.abs)
    .sort((a, b) => b - a)[keep - 1];
  const out = new Float64Array(coefs.length);
  for (let i = 0; i < coefs.length; i += 1) {
    if (Math.abs(coefs[i]) >= cutoff) out[i] = coefs[i];
  }
  return out;
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function transform(img: RawImage): Float64Array[] {
  return toChannels(img).map((channel) => forward2D(channel, img.w, img.h));
}

export function encode(img: RawImage, opts: EncodeOptions): string {
  const coefs = transform(img);
  if (opts.mode === 'lossy') {
    const kept = coefs.map((channel) => keepLargest(channel, opts.keepFraction));
    return encodeText({ w: img.w, h: img.h, channels: img.channels, decimals: 1 }, kept);
  }

  // exact: verify by decoding; raise decimals until the bytes match.
  for (let decimals = 1; decimals <= 4; decimals += 1) {
    const text = encodeText({ w: img.w, h: img.h, channels: img.channels, decimals }, coefs);
    const roundTrip = decode(text);
    if (bytesEqual(roundTrip.data, img.data)) return text;
  }
  throw new Error('exact encoding failed');
}

export function decode(text: string): RawImage {
  const decoded = decodeText(text);
  const channels = decoded.coefs.map((channel) => inverse2D(channel, decoded.header.w, decoded.header.h));
  return fromChannels(decoded.header.w, decoded.header.h, channels);
}
