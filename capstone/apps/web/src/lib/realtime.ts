import Pusher from 'pusher-js';

const key = import.meta.env.VITE_PUSHER_KEY ?? '';
const cluster = import.meta.env.VITE_PUSHER_CLUSTER ?? '';

export const isRealtimeConfigured = key.length > 0 && cluster.length > 0;

let client: Pusher | null = null;

/** 1 kết nối WebSocket dùng chung cho cả app (khởi tạo lười, chỉ khi có module cần real-time). */
function getClient(): Pusher | null {
  if (!isRealtimeConfigured) return null;
  client ??= new Pusher(key, { cluster, forceTLS: true });
  return client;
}

/**
 * Đăng ký 1 sự kiện trên kênh public. Trả về hàm huỷ để dùng thẳng làm cleanup của useEffect.
 * Payload là `unknown`: nơi nhận BẮT BUỘC parse bằng Zod trước khi dùng.
 */
export function subscribe(channelName: string, eventName: string, handler: (data: unknown) => void): () => void {
  const pusher = getClient();
  if (!pusher) return () => {};
  const channel = pusher.subscribe(channelName);
  channel.bind(eventName, handler);
  return () => {
    channel.unbind(eventName, handler);
  };
}