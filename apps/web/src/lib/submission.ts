/** Một lần đăng: nội dung (fingerprint) và id gửi kèm để server nhận ra request lặp. */
export interface Submission {
  fingerprint: string;
  clientRequestId: string;
}

/**
 * Giữ nguyên clientRequestId khi người dùng bấm lại với CÙNG nội dung sau khi lỗi:
 * lần trước server có thể đã lưu xong mà response bị mất, id mới sẽ tạo bài thứ hai.
 * Nội dung khác -> id mới. Nơi gọi phải bỏ `previous` (null) sau khi đăng thành công.
 */
export function nextSubmission(previous: Submission | null, caption: string, media: File): Submission {
  const fingerprint = JSON.stringify([caption, media.name, media.size, media.lastModified]);
  if (previous?.fingerprint === fingerprint) return previous;
  return { fingerprint, clientRequestId: crypto.randomUUID() };
}
