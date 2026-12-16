/**
 * Phát real-time theo kiểu best-effort: document đã nằm trong MongoDB thì request đã thành công.
 * Pusher lỗi mà trả 500 sẽ khiến người dùng bấm đăng lại; client khác vẫn thấy bài ở lần tải feed sau.
 */
export async function publishBestEffort(event: string, publish: () => Promise<void>): Promise<void> {
  try {
    await publish();
  } catch (error) {
    console.error(`[api] real-time publish failed (${event}):`, error);
  }
}
