import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary';
import { env } from '../env.js';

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