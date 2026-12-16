import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary';
import { z } from 'zod';
import { env } from '../env.js';
import { StoredImageSchema, type StoredImage } from './uploadedImage.js';

cloudinary.config({
  cloud_name: env.CLOUDINARY_CLOUD_NAME,
  api_key: env.CLOUDINARY_API_KEY,
  api_secret: env.CLOUDINARY_API_SECRET,
  secure: true,
});

export const ALLOWED_FORMATS = 'jpg,png,webp';
/** Contract Slide 30: chữ ký sống tối đa 1 giờ (Cloudinary từ chối timestamp cũ hơn 3600s). */
export const SIGNATURE_TTL_SECONDS = 3600;

/**
 * Ký upload trực tiếp (Slide 30). Chỉ ký tham số cố định do SERVER quyết định;
 * client không thể đổi folder / định dạng mà chữ ký vẫn đúng.
 * Cloudinary tự từ chối chữ ký có timestamp cũ hơn 1 giờ.
 */
export function signDirectUpload() {
  const timestamp = Math.round(Date.now() / 1000);
  const folder = env.CLOUDINARY_FOLDER;
  const signature = cloudinary.utils.api_sign_request(
    { timestamp, folder, allowed_formats: ALLOWED_FORMATS },
    env.CLOUDINARY_API_SECRET,
  );

  return {
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY, // API key là public; API secret KHÔNG trả về.
    timestamp,
    signature,
    folder,
    allowedFormats: ALLOWED_FORMATS,
    ttl: SIGNATURE_TTL_SECONDS,
  };
}

/** Chỉ cho avatar nhỏ (≤ 5MB) đã qua Multer + magic bytes. */
export function uploadAvatarBuffer(buffer: Buffer, uid: string): Promise<UploadApiResponse> {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `${env.CLOUDINARY_FOLDER}/avatars`,
        public_id: uid,
        overwrite: true,
        allowed_formats: ALLOWED_FORMATS.split(','),
      },
      (error, result) => {
        if (error || !result) reject(error ?? new Error('Cloudinary upload failed'));
        else resolve(result);
      },
    );
    stream.end(buffer);
  });
}
const LOOKUP_TIMEOUT_MS = 5_000;
/** SDK bọc lỗi HTTP trong `{ error }`, kèm cả `request_options.auth` chứa API secret: không log nguyên object này. */
const CloudinaryErrorSchema = z.object({ error: z.object({ http_code: z.number(), message: z.string() }) });

/** Tuỳ chọn `timeout` của SDK không huỷ request (không ai nghe sự kiện 'timeout'), nên tự giới hạn thời gian chờ. */
const timeoutAfter = (ms: number): Promise<never> =>
  new Promise((_resolve, reject) => {
    setTimeout(() => reject(new Error(`Cloudinary did not answer within ${ms} ms`)), ms).unref();
  });

/** 404 nghĩa là không có ảnh; lỗi khác thì chỉ giữ lại câu mô tả, không kèm object gốc. */
const onLookupError = (reason: unknown): null => {
  const { data } = CloudinaryErrorSchema.safeParse(reason);
  if (data?.error.http_code === 404) return null;
  if (reason instanceof Error) throw reason;
  throw new Error(`Cloudinary: ${data?.error.message ?? 'unknown error'}`);
};

/** Hỏi Cloudinary (Admin API) định dạng và dung lượng thật của một ảnh đã tải lên. */
export const lookupImage = async (publicId: string, timeoutMs = LOOKUP_TIMEOUT_MS): Promise<StoredImage | null> => {
  const answer: unknown = await Promise.race([
    cloudinary.api.resource(publicId).catch(onLookupError),
    timeoutAfter(timeoutMs),
  ]);
  return StoredImageSchema.nullable().parse(answer);
};
