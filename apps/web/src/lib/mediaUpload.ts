import {
  CloudinaryUploadResultSchema,
  SignRequestSchema,
  SignResponseSchema,
  type CloudinaryUploadResult,
  type SignResponse,
} from '../types/media';

/** Lỗi có mã HTTP để UI phân biệt 400 / 401 / 5xx. */
export class UploadError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = 'UploadError';
    this.status = status;
  }
}

/**
 * BƯỚC 1 — Xin chữ ký ngắn hạn từ Express 5.
 * Chỉ gửi metadata (mimeType, size); file binary chưa rời trình duyệt.
 */
export async function requestUploadSignature(
  file: File,
  idToken: string,
  signal?: AbortSignal,
): Promise<SignResponse> {
  const body = SignRequestSchema.parse({ mimeType: file.type, size: file.size });

  const res = await fetch('/api/v2/media/sign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify(body),
    signal,
  });

  // Luôn kiểm tra res.ok TRƯỚC khi đọc body (Challenge D, Slide 28).
  if (!res.ok) throw new UploadError(`Ký upload thất bại (HTTP ${res.status})`, res.status);

  const parsed = SignResponseSchema.safeParse(await res.json());
  if (!parsed.success) throw new UploadError('Phản hồi ký upload không đúng schema');
  return parsed.data;
}

/** Ghép multipart cho Cloudinary bằng native FormData (tham số phải khớp đúng những gì server đã ký). */
export function buildCloudinaryFormData(file: File, signed: SignResponse): FormData {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('api_key', signed.apiKey);
  formData.append('timestamp', String(signed.timestamp));
  formData.append('signature', signed.signature);
  formData.append('folder', signed.folder);
  formData.append('allowed_formats', signed.allowedFormats);
  return formData;
}

/**
 * BƯỚC 2 — Upload binary TRỰC TIẾP lên Cloudinary.
 * Dùng XMLHttpRequest vì fetch chưa có sự kiện tiến độ upload.
 */
export function uploadToCloudinary(
  file: File,
  signed: SignResponse,
  onProgress: (percent: number) => void,
  signal?: AbortSignal,
): Promise<CloudinaryUploadResult> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `https://api.cloudinary.com/v1_1/${signed.cloudName}/image/upload`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };

    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new UploadError(`Cloudinary từ chối file (HTTP ${xhr.status})`, xhr.status));
        return;
      }
      try {
        const parsed = CloudinaryUploadResultSchema.safeParse(JSON.parse(xhr.responseText));
        if (!parsed.success) throw new Error('schema');
        resolve(parsed.data);
      } catch {
        reject(new UploadError('Phản hồi Cloudinary không hợp lệ', xhr.status));
      }
    };

    xhr.onerror = () => reject(new UploadError('Lỗi mạng khi upload'));
    xhr.onabort = () => reject(new UploadError('Đã huỷ upload'));

    if (signal) {
      if (signal.aborted) {
        reject(new UploadError('Đã huỷ upload'));
        return;
      }
      signal.addEventListener('abort', () => xhr.abort(), { once: true });
    }

    xhr.send(buildCloudinaryFormData(file, signed));
  });
}