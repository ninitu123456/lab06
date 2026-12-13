import { describe, expect, it } from 'vitest';
import { sniffImageType } from '../src/lib/magicBytes.js';

describe('sniffImageType', () => {
  it('detects JPEG (FF D8 FF)', () => {
    expect(sniffImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
  });

  it('detects PNG (89 50 4E 47 0D 0A 1A 0A)', () => {
    expect(sniffImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('image/png');
  });

  it('detects WebP (RIFF....WEBP)', () => {
    const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBP')]);
    expect(sniffImageType(webp)).toBe('image/webp');
  });

  it('rejects a Windows executable renamed to .jpg (MZ header)', () => {
    expect(sniffImageType(Buffer.from([0x4d, 0x5a, 0x90, 0x00]))).toBeNull();
  });

  it('rejects an empty buffer', () => {
    expect(sniffImageType(Buffer.alloc(0))).toBeNull();
  });
});