const CLOUDINARY_ORIGIN = 'https://res.cloudinary.com/';
const UPLOAD_SEGMENT = '/image/upload/';

/**
 * Chèn transformation của Cloudinary vào URL ảnh: f_auto (WebP/AVIF tuỳ trình duyệt),
 * q_auto (nén tự động), c_limit + w_<width> (không phóng to quá ảnh gốc).
 * URL không phải Cloudinary (blob: preview của card tạm, ảnh ngoài) -> trả nguyên.
 */
export function cloudinaryImage(url: string, width: number): string {
  if (!url.startsWith(CLOUDINARY_ORIGIN)) return url;
  const index = url.indexOf(UPLOAD_SEGMENT);
  if (index === -1) return url;

  const head = url.slice(0, index + UPLOAD_SEGMENT.length);
  const tail = url.slice(index + UPLOAD_SEGMENT.length);
  return `${head}f_auto,q_auto,c_limit,w_${width}/${tail}`;
}

/** srcset cho ảnh responsive; undefined nếu URL không phải ảnh Cloudinary. */
export function cloudinarySrcSet(url: string, widths: readonly number[]): string | undefined {
  const first = widths[0];
  if (first === undefined || cloudinaryImage(url, first) === url) return undefined;
  return widths.map((width) => `${cloudinaryImage(url, width)} ${width}w`).join(', ');
}