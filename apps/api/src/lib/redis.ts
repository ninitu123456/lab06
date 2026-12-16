import { createClient } from 'redis';

/** Redis chỉ giữ bộ đếm: chậm hoặc mất kết nối thì lệnh phải báo lỗi ngay, không được giữ request chờ. */
export function createRedis(url: string) {
  const client = createClient({
    url,
    disableOfflineQueue: true,
    commandOptions: { timeout: 500, rejectInFlight: true },
    socket: { connectTimeout: 2_000, reconnectStrategy: (retries) => Math.min(retries * 500, 10_000) },
  });
  // Không có listener 'error' thì Node coi đây là exception và tắt cả server.
  client.on('error', (error: Error) => console.error('[api] Redis connection error:', error.message || error.name));
  return client;
}

export type Redis = ReturnType<typeof createRedis>;
