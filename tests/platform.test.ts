import { describe, expect, it } from 'vitest';
import { equationFilename } from '../src/web/platform';

describe('equationFilename', () => {
  it('builds the expected download name', () => {
    expect(equationFilename(128, 96, 'exact')).toBe('eqimg-128x96-exact.txt');
    expect(equationFilename(256, 256, 'lossy')).toBe('eqimg-256x256-lossy.txt');
  });
});
