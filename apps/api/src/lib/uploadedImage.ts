import { z } from 'zod';
import { HttpError } from '../middleware/errorHandler.js';
import { MAX_MEDIA_BYTES } from './schemas.js';

/** Phần cần dùng trong kết quả của Cloudinary: định dạng do Cloudinary đọc từ nội dung file, không phải từ tên file. */
export const StoredImageSchema = z.object({
  resource_type: z.string(),
  format: z.string(),
  bytes: z.number().int().nonnegative(),
});
export type StoredImage = z.infer<typeof StoredImageSchema>;

/** null: Cloudinary không có ảnh này. Ném lỗi: không hỏi được Cloudinary. */
export type LookupImage = (publicId: string) => Promise<StoredImage | null>;

const FORMATS = new Set(['jpg', 'png', 'webp']);

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Lấy public_id từ URL mà Cloudinary trả về sau khi upload: .../image/upload/v<số>/<folder>/<id>.<đuôi>.
 * So khớp toàn bộ URL. Chỉ kiểm tra đoạn đầu thì chèn được phép biến đổi, ví dụ l_fetch, để chèn ảnh từ trang khác.
 */
export function createPublicIdParser(cloudName: string, folder: string) {
  const pattern = new RegExp(
    `^https://res\\.cloudinary\\.com/${escapeRegExp(cloudName)}/image/upload/(?:v\\d+/)?(${escapeRegExp(folder)}/[\\w-]+)\\.(?:jpe?g|png|webp)$`,
  );
  return (url: string): string | null => pattern.exec(url)?.[1] ?? null;
}

/** Chặn bài viết và story trỏ tới file không phải ảnh, ảnh quá lớn, hoặc ảnh chưa từng được tải lên. */
export function createImageVerifier(toPublicId: (url: string) => string | null, lookup: LookupImage) {
  return async (url: string): Promise<void> => {
    const publicId = toPublicId(url);
    if (!publicId) throw new HttpError(400, 'mediaUrl must come from our Cloudinary folder');

    let image: StoredImage | null;
    try {
      image = await lookup(publicId);
    } catch (error) {
      // Không kiểm tra được thì không lưu: client gửi lại được, còn bài đã lưu thì mọi người đều thấy.
      console.error('[api] cannot verify an uploaded image:', error instanceof Error ? error.message : error);
      throw new HttpError(503, 'Cannot verify the uploaded image right now, try again');
    }
    if (!image) throw new HttpError(400, 'The image was not uploaded');
    if (image.resource_type !== 'image' || !FORMATS.has(image.format)) {
      throw new HttpError(400, 'The uploaded file is not a JPEG, PNG or WebP image');
    }
    // Dung lượng ở bước xin chữ ký là do client khai báo; đây mới là số thật.
    if (image.bytes > MAX_MEDIA_BYTES) throw new HttpError(400, 'The uploaded image is larger than 5MB');
  };
}
