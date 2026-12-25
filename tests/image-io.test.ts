import { describe, expect, it } from 'vitest';
import { isImageFile } from '../src/web/image-io';

describe('isImageFile', () => {
  it('accepts image MIME types, including phone formats we may still reject at decode', () => {
    expect(isImageFile({ type: 'image/png' })).toBe(true);
    expect(isImageFile({ type: 'image/jpeg' })).toBe(true);
    expect(isImageFile({ type: 'image/heic' })).toBe(true);
  });

  it('lets decode decide when the browser supplies no MIME type', () => {
    expect(isImageFile({ type: '' })).toBe(true);
  });

  it('rejects non-image MIME types and missing files', () => {
    expect(isImageFile({ type: 'text/plain' })).toBe(false);
    expect(isImageFile({ type: 'application/pdf' })).toBe(false);
    expect(isImageFile(null)).toBe(false);
    expect(isImageFile(undefined)).toBe(false);
  });
});
