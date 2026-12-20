import { describe, expect, it } from 'vitest';
import { kindOf, sniffMediaType } from '../src/lib/magicBytes.js';

const bytes = (...values: number[]) => new Uint8Array([...values, ...new Array(16).fill(0)].slice(0, 16));
const text = (s: string) => [...s].map((c) => c.charCodeAt(0));

describe('sniffMediaType', () => {
  it('recognises the supported formats from their real signatures', () => {
    expect(sniffMediaType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(sniffMediaType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe('image/png');
    expect(sniffMediaType(bytes(...text('RIFF'), 0, 0, 0, 0, ...text('WEBP')))).toBe('image/webp');
    expect(sniffMediaType(bytes(0, 0, 0, 0x20, ...text('ftypisom')))).toBe('video/mp4');
    expect(sniffMediaType(bytes(0x1a, 0x45, 0xdf, 0xa3))).toBe('video/webm');
  });

  it('rejects executables, GIFs and empty input', () => {
    expect(sniffMediaType(bytes(0x4d, 0x5a, 0x90, 0x00))).toBeNull(); // Windows .exe "MZ"
    expect(sniffMediaType(bytes(...text('GIF89a')))).toBeNull();
    expect(sniffMediaType(new Uint8Array())).toBeNull();
  });

  it('a RIFF container that is not WebP (e.g. WAV) is rejected', () => {
    expect(sniffMediaType(bytes(...text('RIFF'), 0, 0, 0, 0, ...text('WAVE')))).toBeNull();
  });
});

describe('kindOf', () => {
  it('maps MIME types to image/video', () => {
    expect(kindOf('image/webp')).toBe('image');
    expect(kindOf('video/mp4')).toBe('video');
  });
});