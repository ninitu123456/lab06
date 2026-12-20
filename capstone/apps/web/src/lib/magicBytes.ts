// Bản phía trình duyệt của capstone/apps/api/src/lib/magicBytes.ts (2 app build riêng nên giữ 2 bản, có test đối xứng).
export type MediaKind = 'image' | 'video';

export const MEDIA_RULES = {
  image: { mimeTypes: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 5 * 1024 * 1024 },
  video: { mimeTypes: ['video/mp4', 'video/webm'], maxBytes: 50 * 1024 * 1024 },
} as const;

export type MediaMimeType = (typeof MEDIA_RULES)[MediaKind]['mimeTypes'][number];

export const MAGIC_HEADER_LENGTH = 16;

const ascii = (bytes: Uint8Array, offset: number, text: string) =>
  [...text].every((char, i) => bytes[offset + i] === char.charCodeAt(0));

/** Nhận diện định dạng thật từ magic bytes (không tin đuôi file / file.type). */
export function sniffMediaType(bytes: Uint8Array): MediaMimeType | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, i) => bytes[i] === byte)) return 'image/png';
  if (ascii(bytes, 0, 'RIFF') && ascii(bytes, 8, 'WEBP')) return 'image/webp';
  if (ascii(bytes, 4, 'ftyp')) return 'video/mp4';
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return 'video/webm';
  return null;
}

export function isAllowedFor(kind: MediaKind, mimeType: string): mimeType is MediaMimeType {
  return (MEDIA_RULES[kind].mimeTypes as readonly string[]).includes(mimeType);
}

/** Đọc 16 byte đầu file (không đọc cả file vào RAM). */
export async function readMagicHeader(file: Blob): Promise<Uint8Array> {
  return new Uint8Array(await file.slice(0, MAGIC_HEADER_LENGTH).arrayBuffer());
}

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}