import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildCloudinaryFormData, requestUploadSignature, UploadError, type SignResponse } from './mediaUpload';

const jpeg = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])], 'proof.jpg', { type: 'image/jpeg' });
const fakeJpeg = new File([new Uint8Array([0x4d, 0x5a, 0x90, 0x00])], 'virus.jpg', { type: 'image/jpeg' });

const signed: SignResponse = {
  cloudName: 'demo',
  apiKey: '123',
  timestamp: 1765600000,
  signature: 'a'.repeat(40),
  folder: 's3t-pulse/images',
  allowedFormats: 'jpg,png,webp',
  resourceType: 'image',
  ttl: 3600,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('requestUploadSignature', () => {
  it('sends only metadata + the base64 magic header with a Bearer token', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(signed), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(requestUploadSignature(jpeg, 'image', 'token-1')).resolves.toEqual(signed);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/v2/media/sign');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer token-1' });
    expect(JSON.parse(init.body as string)).toEqual({ mimeType: 'image/jpeg', size: 7, magic: expect.any(String) });
  });

  it('blocks a disguised executable BEFORE any network call', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(requestUploadSignature(fakeJpeg, 'image', 't')).rejects.toBeInstanceOf(UploadError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('blocks a video passed to the image uploader', async () => {
    const mp4 = new File([new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70])], 'a.mp4', { type: 'video/mp4' });
    await expect(requestUploadSignature(mp4, 'image', 't')).rejects.toThrow('Chỉ nhận ảnh');
  });
});

describe('buildCloudinaryFormData', () => {
  it('echoes exactly the signed params and never includes a secret', () => {
    const formData = buildCloudinaryFormData(jpeg, signed);
    expect(formData.get('signature')).toBe(signed.signature);
    expect(formData.get('folder')).toBe('s3t-pulse/images');
    expect(formData.get('allowed_formats')).toBe('jpg,png,webp');
    expect(formData.has('api_secret')).toBe(false);
  });
});