import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildCloudinaryFormData, requestUploadSignature, UploadError } from './mediaUpload';
import type { SignResponse } from '../types/media';

const signed: SignResponse = {
  cloudName: 'demo-cloud',
  apiKey: '123456789012345',
  timestamp: 1765600000,
  signature: 'a'.repeat(40),
  folder: 'evidence-feed',
  allowedFormats: 'jpg,png,webp',
  ttl: 3600,
};

const jpeg = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'proof.jpg', { type: 'image/jpeg' });

// Mock ĐẦY ĐỦ Response (ok + status), không chỉ { json } (Slide 29 #5 — Loose API Mocking).
const mockFetch = (status: number, body: unknown) =>
  vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('requestUploadSignature', () => {
  it('returns the validated signature on HTTP 200', async () => {
    vi.stubGlobal('fetch', mockFetch(200, signed));
    await expect(requestUploadSignature(jpeg, 'token')).resolves.toEqual(signed);
  });

  it('sends only metadata (no binary) with a Bearer token', async () => {
    const fetchMock = mockFetch(200, signed);
    vi.stubGlobal('fetch', fetchMock);
    await requestUploadSignature(jpeg, 'token-123');

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/v2/media/sign');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer token-123' });
    expect(JSON.parse(init.body as string)).toEqual({ mimeType: 'image/jpeg', size: 3 });
  });

  it('throws UploadError with status 401 when the token is rejected', async () => {
    vi.stubGlobal('fetch', mockFetch(401, { error: 'Unauthorized' }));
    await expect(requestUploadSignature(jpeg, 'bad')).rejects.toMatchObject({
      name: 'UploadError',
      status: 401,
    });
  });

  it('throws when the signature ttl is longer than 1 hour (contract Slide 30)', async () => {
    vi.stubGlobal('fetch', mockFetch(200, { ...signed, ttl: 7200 }));
    await expect(requestUploadSignature(jpeg, 'token')).rejects.toBeInstanceOf(UploadError);
  });

  it('throws when the server leaks an unexpected payload shape', async () => {
    vi.stubGlobal('fetch', mockFetch(200, { uploadUrl: 'https://x.y' }));
    await expect(requestUploadSignature(jpeg, 'token')).rejects.toBeInstanceOf(UploadError);
  });

  it('rejects disallowed MIME types before any network call', async () => {
    const fetchMock = mockFetch(200, signed);
    vi.stubGlobal('fetch', fetchMock);
    const exe = new File(['MZ'], 'virus.exe', { type: 'application/x-msdownload' });
    await expect(requestUploadSignature(exe, 'token')).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('buildCloudinaryFormData', () => {
  it('echoes exactly the signed params and never includes an API secret', () => {
    const formData = buildCloudinaryFormData(jpeg, signed);
    expect(formData.get('signature')).toBe(signed.signature);
    expect(formData.get('timestamp')).toBe(String(signed.timestamp));
    expect(formData.get('folder')).toBe('evidence-feed');
    expect(formData.get('allowed_formats')).toBe('jpg,png,webp');
    expect(formData.get('file')).toBeInstanceOf(File);
    expect(formData.has('api_secret')).toBe(false);
  });
});