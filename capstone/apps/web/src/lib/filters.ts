import type { Dossier, DossierStatus } from '../types/contracts';

export interface DossierFilter {
  status: DossierStatus | 'all';
  query: string;
}

/** Bỏ dấu tiếng Việt + về chữ thường để tìm "ho so" khớp "Hồ sơ". */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

/**
 * View lọc DẪN XUẤT (Lab 3): tính từ danh sách gốc + bộ lọc, không lưu thêm state.
 * Trả lại đúng mảng gốc khi không lọc gì -> useMemo/React bỏ qua render thừa.
 */
export function filterDossiers(dossiers: Dossier[], filter: DossierFilter): Dossier[] {
  const query = normalizeText(filter.query);
  if (filter.status === 'all' && query === '') return dossiers;

  return dossiers.filter((dossier) => {
    if (filter.status !== 'all' && dossier.status !== filter.status) return false;
    if (query === '') return true;
    return normalizeText(`${dossier.title} ${dossier.summary}`).includes(query);
  });
}