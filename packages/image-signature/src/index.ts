export type ImageMimeType = 'image/jpeg' | 'image/png' | 'image/webp';

/** Số byte đầu file cần đọc để nhận ra mọi định dạng bên dưới. */
export const SIGNATURE_BYTES = 12;

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0): boolean =>
  signature.every((byte, index) => bytes[offset + index] === byte);

/**
 * Loại ảnh THẬT theo chữ ký nhị phân (magic bytes), hoặc null nếu không phải ảnh được nhận.
 * Không tin đuôi file hay MIME do client khai báo: cả hai đổi được chỉ bằng cách đổi tên file.
 */
export function sniffImageType(bytes: Uint8Array): ImageMimeType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  // "RIFF" <4 byte độ dài> "WEBP". WAV và AVI cũng bắt đầu bằng RIFF nên phải kiểm tra cả hai chỗ.
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp';
  return null;
}
