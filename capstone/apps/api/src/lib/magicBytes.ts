export type MediaKind = 'image' | 'video';

export const MEDIA_RULES = {
  image: { mimeTypes: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 5 * 1024 * 1024, formats: 'jpg,png,webp' },
  video: { mimeTypes: ['video/mp4', 'video/webm'], maxBytes: 50 * 1024 * 1024, formats: 'mp4,webm' },
} as const;

export type MediaMimeType = (typeof MEDIA_RULES)[MediaKind]['mimeTypes'][number];

export const ALL_MEDIA_MIME_TYPES = [
  ...MEDIA_RULES.image.mimeTypes,
  ...MEDIA_RULES.video.mimeTypes,
] as const satisfies readonly MediaMimeType[];

/** Số byte đầu file cần để nhận diện mọi định dạng hỗ trợ. */
export const MAGIC_HEADER_LENGTH = 16;

const ascii = (bytes: Uint8Array, offset: number, text: string) =>
  [...text].every((char, i) => bytes[offset + i] === char.charCodeAt(0));

/**
 * Nhận diện định dạng THẬT từ chữ ký nhị phân (magic bytes), không tin đuôi file hay MIME do client khai báo.
 * JPEG FF D8 FF · PNG 89 50 4E 47 0D 0A 1A 0A · WebP "RIFF"...."WEBP" · MP4 "....ftyp" · WebM 1A 45 DF A3
 */
export function sniffMediaType(bytes: Uint8Array): MediaMimeType | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, i) => bytes[i] === byte)) return 'image/png';
  if (ascii(bytes, 0, 'RIFF') && ascii(bytes, 8, 'WEBP')) return 'image/webp';
  if (ascii(bytes, 4, 'ftyp')) return 'video/mp4';
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return 'video/webm';
  return null;
}

export function kindOf(mimeType: MediaMimeType): MediaKind {
  return (MEDIA_RULES.video.mimeTypes as readonly string[]).includes(mimeType) ? 'video' : 'image';
}