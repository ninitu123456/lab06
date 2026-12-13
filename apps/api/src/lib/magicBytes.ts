export type SniffedImageType = 'image/jpeg' | 'image/png' | 'image/webp';

const startsWith = (buffer: Uint8Array, signature: readonly number[], offset = 0): boolean =>
  buffer.length >= offset + signature.length &&
  signature.every((byte, index) => buffer[offset + index] === byte);

/**
 * Xác định loại ảnh THẬT dựa trên chữ ký nhị phân (magic bytes),
 * KHÔNG tin `file.mimetype` hay đuôi file do client gửi (có thể giả mạo).
 */
export function sniffImageType(buffer: Uint8Array): SniffedImageType | null {
  if (startsWith(buffer, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  // WebP: "RIFF" .... "WEBP"
  if (startsWith(buffer, [0x52, 0x49, 0x46, 0x46]) && startsWith(buffer, [0x57, 0x45, 0x42, 0x50], 8)) {
    return 'image/webp';
  }
  return null;
}