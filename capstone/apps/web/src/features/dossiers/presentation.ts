import type { DossierStatus } from '../../types/contracts';

export const STATUS_LABELS: Record<DossierStatus, string> = {
  open: 'Đang mở',
  verified: 'Đã xác minh',
  archived: 'Lưu trữ',
};

const dateFormatter = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' });

export function formatDateTime(iso: string): string {
  return dateFormatter.format(new Date(iso));
}

/** Ảnh thu nhỏ qua Cloudinary transformation: crop đúng khung, tự chọn định dạng/chất lượng (nhẹ hơn ảnh gốc). */
export function thumbnailUrl(url: string, width: number, height: number): string {
  return url.replace('/upload/', `/upload/c_fill,w_${width},h_${height},f_auto,q_auto/`);
}