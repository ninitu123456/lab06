export interface CountSources {
  /** Số lúc tải trang. */
  server: number;
  /** Số mới nhất từ Pusher (nếu có). */
  live: number | undefined;
  /** Số server trả về sau khi chính mình ký. */
  confirmed: number | null;
  /** Đang ký: tối thiểu phải hiển thị (số lúc bấm + 1). */
  optimisticFloor: number | null;
}

/**
 * Lấy số lớn nhất từ mọi nguồn (bộ đếm chỉ tăng).
 * Optimistic dùng "sàn" thay vì +1: nếu sự kiện Pusher của chính lượt ký này về trước response,
 * số vẫn đúng (không bị cộng 2 lần).
 */
export function displayedCount({ server, live, confirmed, optimisticFloor }: CountSources): number {
  const base = Math.max(server, live ?? 0, confirmed ?? 0);
  return optimisticFloor === null ? base : Math.max(base, optimisticFloor);
}

export function progressPercent(count: number, goal: number): number {
  if (goal <= 0) return 0;
  return Math.min(100, Math.round((count / goal) * 100));
}