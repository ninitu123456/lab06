import { describe, expect, it } from 'vitest';
import { readImageType } from './imageFile';

const JPEG = [0xff, 0xd8, 0xff, 0xe0];

describe('readImageType', () => {
  it('trusts the bytes, not the name or the declared type', async () => {
    const disguised = new File(['MZ\x90\x00 this program cannot be run in DOS mode'], 'anh.jpg', { type: 'image/jpeg' });
    const misnamed = new File([Uint8Array.from(JPEG)], 'anh.png', { type: 'image/png' });
    await expect(readImageType(disguised)).resolves.toBeNull();
    await expect(readImageType(misnamed)).resolves.toBe('image/jpeg');
  });

  it('reads only the first bytes of the file', async () => {
    const file = new File([Uint8Array.from(JPEG), new Uint8Array(5 * 1024 * 1024)], 'anh.jpg');
    file.arrayBuffer = () => Promise.reject(new Error('read the whole file'));
    await expect(readImageType(file)).resolves.toBe('image/jpeg');
  });
});
