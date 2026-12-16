// Điểm vào duy nhất của apps/web tới thư viện dùng chung với apps/api.
import { SIGNATURE_BYTES, sniffImageType, type ImageMimeType } from '../../../../packages/image-signature/src';

export const NOT_AN_IMAGE = 'File này không phải ảnh JPEG, PNG hoặc WebP. Hãy chọn một ảnh khác.';

/**
 * Loại ảnh theo các byte đầu của file. `file.type` chỉ là đoán từ đuôi: đổi tên virus.exe thành anh.jpg
 * thì trình duyệt cũng báo image/jpeg. Chỉ đọc vài byte nên ảnh 5MB cũng xong ngay.
 */
export async function readImageType(file: Blob): Promise<ImageMimeType | null> {
  return sniffImageType(new Uint8Array(await file.slice(0, SIGNATURE_BYTES).arrayBuffer()));
}
