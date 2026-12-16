import { NOT_AN_IMAGE, readImageType } from './imageFile';
import {
  CloudinaryUploadResultSchema,
  SignRequestSchema,
  SignResponseSchema,
  type CloudinaryUploadResult,
  type SignResponse,
} from '../types/media';

/**
 * Nguyên nhân thất bại. Chỉ `network` (chưa chắc tới được server) là đáng để app tự gửi lại;
 * các loại còn lại phải báo cho người dùng.
 */
export type UploadErrorKind = 'network' | 'timeout' | 'aborted' | 'http' | 'invalid';

/** Lỗi có mã HTTP để UI phân biệt 400 / 401 / 5xx. */
export class UploadError extends Error {
  readonly status: number | null;
  readonly kind: UploadErrorKind;

  constructor(message: string, status: number | null = null, kind?: UploadErrorKind) {
    super(message);
    this.name = 'UploadError';
    this.status = status;
    this.kind = kind ?? (status === null ? 'invalid' : 'http');
  }
}

/** Lý do huỷ do app đặt (timeout, người dùng huỷ) đi theo signal; không có thì coi là người dùng huỷ. */
function abortError(signal?: AbortSignal): UploadError {
  return signal?.reason instanceof UploadError
    ? signal.reason
    : new UploadError('Đã huỷ upload', null, 'aborted');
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
  // Đứng trước mọi lời gọi mạng: file giả ảnh không được cấp chữ ký. Gửi loại thật, không gửi file.type.
  const mimeType = await readImageType(file);
  if (!mimeType) throw new UploadError(NOT_AN_IMAGE);
  const body = SignRequestSchema.parse({ mimeType, size: file.size });

  const res = await fetch('/api/v2/media/sign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify(body),
    signal,
  });

  // Luôn kiểm tra res.ok TRƯỚC khi đọc body (Challenge D, Slide 28).
  if (res.status === 429) {
    const seconds = Number(res.headers.get('Retry-After'));
    throw new UploadError(`Bạn tải ảnh lên quá nhanh, hãy thử lại sau ${seconds > 0 ? `${seconds} giây` : 'ít phút'}`, 429);
  }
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

    xhr.onerror = () => reject(new UploadError('Lỗi mạng khi upload', null, 'network'));
    xhr.onabort = () => reject(abortError(signal));

    if (signal) {
      if (signal.aborted) {
        reject(abortError(signal));
        return;
      }
      signal.addEventListener('abort', () => xhr.abort(), { once: true });
    }

    xhr.send(buildCloudinaryFormData(file, signed));
  });
}