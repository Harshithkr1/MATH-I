import { decode, encode, type RawImage } from '../core/codec';
import { decodeText } from '../core/format';

export type WorkerRequest =
  | { id: number; type: 'encode'; image: RawImage; mode: 'exact' | 'lossy'; keepFraction: number }
  | { id: number; type: 'decode'; text: string };

export type WorkerResponse =
  | { id: number; ok: true; type: 'encode'; text: string }
  | { id: number; ok: true; type: 'decode'; image: RawImage; checksumOk: boolean }
  | { id: number; ok: false; error: string; name: string };

function toMessage(error: unknown): { error: string; name: string } {
  if (error instanceof Error) return { error: error.message, name: error.name };
  return { error: String(error), name: 'Error' };
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === 'encode') {
      const text =
        msg.mode === 'exact'
          ? encode(msg.image, { mode: 'exact' })
          : encode(msg.image, { mode: 'lossy', keepFraction: msg.keepFraction });
      const response: WorkerResponse = { id: msg.id, ok: true, type: 'encode', text };
      self.postMessage(response);
      return;
    }

    // decodeText gives checksumOk; decode() does the pixel work.
    const decoded = decodeText(msg.text);
    const image = decode(msg.text);
    const response: WorkerResponse = {
      id: msg.id,
      ok: true,
      type: 'decode',
      image,
      checksumOk: decoded.checksumOk,
    };
    self.postMessage(response);
  } catch (error) {
    const response: WorkerResponse = { id: msg.id, ok: false, ...toMessage(error) };
    self.postMessage(response);
  }
};
