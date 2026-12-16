import { describe, expect, it } from 'vitest';
import { SIGNATURE_BYTES, sniffImageType } from '../src/index.js';

const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

describe('sniffImageType', () => {
  it.each([
    ['image/jpeg', [0xff, 0xd8, 0xff, 0xe0]],
    ['image/jpeg', [0xff, 0xd8, 0xff, 0xe1]],
    ['image/png', PNG],
    ['image/webp', [...ascii('RIFF'), 0x24, 0, 0, 0, ...ascii('WEBP')]],
  ])('recognises %s', (type, bytes) => {
    expect(sniffImageType(Uint8Array.from(bytes))).toBe(type);
  });

  it.each([
    ['a Windows executable', ascii('MZ\x90\x00')],
    ['an ELF executable', [0x7f, ...ascii('ELF')]],
    ['a ZIP or APK', ascii('PK\x03\x04')],
    ['a PDF', ascii('%PDF-1.7')],
    ['a GIF', ascii('GIF89a')],
    ['an SVG, which can carry script', ascii('<svg xmlns="http://www.w3.org/2000/svg">')],
    ['an HTML page', ascii('<!doctype html>')],
    ['a WAV, which also starts with RIFF', [...ascii('RIFF'), 0x24, 0, 0, 0, ...ascii('WAVE')]],
    ['a PNG signature cut short', PNG.slice(0, 7)],
    ['an image signature that is not at the start', [0, 0xff, 0xd8, 0xff]],
    ['an empty file', []],
  ])('rejects %s', (_name, bytes) => {
    expect(sniffImageType(Uint8Array.from(bytes))).toBeNull();
  });

  it('never needs more than SIGNATURE_BYTES', () => {
    const webp = Uint8Array.from([...ascii('RIFF'), 0xff, 0xff, 0xff, 0xff, ...ascii('WEBP'), ...ascii('VP8 ')]);
    expect(sniffImageType(webp.slice(0, SIGNATURE_BYTES))).toBe('image/webp');
    expect(sniffImageType(webp.slice(0, SIGNATURE_BYTES - 1))).toBeNull();
  });
});
