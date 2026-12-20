import { describe, expect, it } from 'vitest';
import { isAllowedFor, readMagicHeader, sniffMediaType, toBase64 } from './magicBytes';

const text = (s: string) => [...s].map((c) => c.charCodeAt(0));

describe('sniffMediaType (browser copy, mirrors the API tests)', () => {
  it('recognises supported formats', () => {
    expect(sniffMediaType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(sniffMediaType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('image/png');
    expect(sniffMediaType(new Uint8Array([...text('RIFF'), 0, 0, 0, 0, ...text('WEBP')]))).toBe('image/webp');
    expect(sniffMediaType(new Uint8Array([0, 0, 0, 0x20, ...text('ftypisom')]))).toBe('video/mp4');
    expect(sniffMediaType(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3]))).toBe('video/webm');
  });

  it('rejects an executable renamed to .jpg', () => {
    expect(sniffMediaType(new Uint8Array([0x4d, 0x5a, 0x90, 0x00]))).toBeNull();
  });
});

describe('helpers', () => {
  it('isAllowedFor checks the per-kind allow-list', () => {
    expect(isAllowedFor('image', 'image/png')).toBe(true);
    expect(isAllowedFor('image', 'video/mp4')).toBe(false);
    expect(isAllowedFor('video', 'video/webm')).toBe(true);
  });

  it('readMagicHeader reads at most 16 bytes', async () => {
    const file = new File([new Uint8Array(1000).fill(7)], 'a.bin');
    expect((await readMagicHeader(file)).length).toBe(16);
  });

  it('toBase64 encodes raw bytes', () => {
    expect(toBase64(new Uint8Array([0xff, 0xd8, 0xff]))).toBe('/9j/');
  });
});