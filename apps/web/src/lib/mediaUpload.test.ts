import { afterEach, describe, expect, it, vi } from 'vitest';
import { NOT_AN_IMAGE } from './imageFile';
import { buildCloudinaryFormData, requestUploadSignature, UploadError, uploadToCloudinary } from './mediaUpload';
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

  it('tells the user how long to wait when the server rate limits signing', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'Too many' }, { status: 429, headers: { 'Retry-After': '7' } })));
    await expect(requestUploadSignature(jpeg, 'token')).rejects.toMatchObject({
      status: 429,
      message: expect.stringContaining('7 giây'),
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

  it('rejects an executable renamed to .jpg before any network call', async () => {
    const fetchMock = mockFetch(200, signed);
    vi.stubGlobal('fetch', fetchMock);
    const exe = new File(['MZ\x90\x00'], 'anh.jpg', { type: 'image/jpeg' });
    await expect(requestUploadSignature(exe, 'token')).rejects.toMatchObject({ kind: 'invalid', message: NOT_AN_IMAGE });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('asks for a signature with the real type when the extension is wrong', async () => {
    const fetchMock = mockFetch(200, signed);
    vi.stubGlobal('fetch', fetchMock);
    await requestUploadSignature(new File([await jpeg.arrayBuffer()], 'anh.png', { type: 'image/png' }), 'token');
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toMatchObject({ mimeType: 'image/jpeg' });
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

/** XHR giả điều khiển được: test tự phát sự kiện progress / load / abort. */
class FakeXhr {
  static last: FakeXhr;
  upload: { onprogress: ((event: { lengthComputable: boolean; loaded: number; total: number }) => void) | null } = {
    onprogress: null,
  };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  status = 0;
  responseText = '';
  url = '';
  constructor() {
    FakeXhr.last = this;
  }
  open(_method: string, url: string) {
    this.url = url;
  }
  send() {}
  abort() {
    this.onabort?.();
  }
  respond(status: number, body: unknown) {
    this.status = status;
    this.responseText = JSON.stringify(body);
    this.onload?.();
  }
}

describe('uploadToCloudinary', () => {
  it('reports upload progress in percent and uploads straight to Cloudinary', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    const onProgress = vi.fn();
    const promise = uploadToCloudinary(jpeg, signed, onProgress);
    const xhr = FakeXhr.last;

    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 3 });
    xhr.upload.onprogress?.({ lengthComputable: false, loaded: 2, total: 0 }); // không rõ tổng -> bỏ qua
    xhr.upload.onprogress?.({ lengthComputable: true, loaded: 3, total: 3 });
    const result = {
      public_id: 'evidence-feed/a',
      secure_url: 'https://res.cloudinary.com/demo-cloud/image/upload/evidence-feed/a.jpg',
      bytes: 3,
      format: 'jpg',
    };
    xhr.respond(200, result);

    await expect(promise).resolves.toEqual(result);
    expect(onProgress.mock.calls).toEqual([[33], [100]]);
    expect(xhr.url).toBe('https://api.cloudinary.com/v1_1/demo-cloud/image/upload');
  });

  it('rejects with the HTTP status when Cloudinary refuses the signature', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    const promise = uploadToCloudinary(jpeg, signed, () => {});
    FakeXhr.last.respond(401, { error: { message: 'Invalid Signature' } });
    await expect(promise).rejects.toMatchObject({ name: 'UploadError', status: 401 });
  });

  it('rejects when the user cancels through AbortController', async () => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    const controller = new AbortController();
    const promise = uploadToCloudinary(jpeg, signed, () => {}, controller.signal);
    controller.abort();
    await expect(promise).rejects.toThrow('Đã huỷ upload');
  });
});
