import { z } from 'zod';
import { ApiError, fetchJson } from './apiClient';
import { isAllowedFor, MEDIA_RULES, readMagicHeader, sniffMediaType, toBase64, type MediaKind } from './magicBytes';

export const SignResponseSchema = z.object({
  cloudName: z.string().min(1),
  apiKey: z.string().min(1),
  timestamp: z.number().int().positive(),
  signature: z.string().regex(/^[a-f0-9]{40,64}$/),
  folder: z.string().min(1),
  allowedFormats: z.string().min(1),
  resourceType: z.enum(['image', 'video']),
  ttl: z.number().int().positive().max(3600),
});
export type SignResponse = z.infer<typeof SignResponseSchema>;

export const CloudinaryUploadSchema = z.object({
  public_id: z.string().min(1),
  secure_url: z.url(),
  resource_type: z.enum(['image', 'video']),
  format: z.string(),
  bytes: z.number().int().nonnegative(),
  width: z.number().int().optional(),
  height: z.number().int().optional(),
  duration: z.number().optional(),
});
export type CloudinaryUpload = z.infer<typeof CloudinaryUploadSchema>;

export class UploadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UploadError';
  }
}

/** Lớp 1 (client): đúng loại, đúng giới hạn dung lượng, nội dung thật khớp MIME — TRƯỚC khi gọi mạng. */
export async function validateMedia(file: File, kind: MediaKind): Promise<string> {
  if (!isAllowedFor(kind, file.type)) {
    throw new UploadError(kind === 'image' ? 'Chỉ nhận ảnh JPEG, PNG hoặc WebP' : 'Chỉ nhận video MP4 hoặc WebM');
  }
  if (file.size > MEDIA_RULES[kind].maxBytes) {
    throw new UploadError(`File vượt quá ${MEDIA_RULES[kind].maxBytes / 1024 / 1024}MB`);
  }
  const header = await readMagicHeader(file);
  if (sniffMediaType(header) !== file.type) {
    throw new UploadError('Nội dung file không khớp định dạng (file có thể đã bị đổi đuôi)');
  }
  return toBase64(header);
}

/** BƯỚC 1 — xin chữ ký ngắn hạn: chỉ gửi metadata + 16 byte đầu, không gửi binary. */
export async function requestUploadSignature(
  file: File,
  kind: MediaKind,
  idToken: string,
  signal?: AbortSignal,
): Promise<SignResponse> {
  const magic = await validateMedia(file, kind);
  return fetchJson('/api/v2/media/sign', SignResponseSchema, {
    signal,
    init: {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ mimeType: file.type, size: file.size, magic }),
    },
  });
}

/** FormData gửi Cloudinary: đúng các tham số đã ký, không bao giờ có API secret. */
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

/** BƯỚC 2 — upload binary thẳng lên Cloudinary (XHR để có tiến độ %), không qua RAM của Express. */
export function uploadToCloudinary(
  file: File,
  signed: SignResponse,
  onProgress: (percent: number) => void,
  signal?: AbortSignal,
): Promise<CloudinaryUpload> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `https://api.cloudinary.com/v1_1/${signed.cloudName}/${signed.resourceType}/upload`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new ApiError(`Cloudinary từ chối upload (HTTP ${xhr.status})`, xhr.status));
        return;
      }
      let body: unknown = null;
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        // body vẫn null -> Zod báo lỗi ngay dưới
      }
      const parsed = CloudinaryUploadSchema.safeParse(body);
      if (parsed.success) resolve(parsed.data);
      else reject(new UploadError('Phản hồi Cloudinary không hợp lệ'));
    };
    xhr.onerror = () => reject(new UploadError('Mất kết nối khi tải lên'));
    xhr.onabort = () => reject(new DOMException('Upload aborted', 'AbortError'));
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });

    xhr.send(buildCloudinaryFormData(file, signed));
  });
}