import Pusher from 'pusher';

export interface Publisher {
  publish(channel: string, event: string, data: unknown): Promise<void>;
}

type Trigger = (channel: string, event: string, data: unknown) => Promise<unknown>;

/**
 * Real-time là phần phụ: Pusher lỗi/timeout -> ghi log, KHÔNG làm hỏng request đã ghi DB thành công.
 * Nhận hàm trigger qua tham số -> test không cần mạng.
 */
export function createSafePublisher(trigger: Trigger): Publisher {
  return {
    async publish(channel, event, data) {
      try {
        await trigger(channel, event, data);
      } catch (error) {
        console.error(
          `[pulse-api] pusher publish ${channel}/${event} failed:`,
          error instanceof Error ? error.message : error,
        );
      }
    },
  };
}

export interface PusherConfig {
  appId: string;
  key: string;
  secret: string;
  cluster: string;
}

export function createPusherPublisher(config: PusherConfig): Publisher {
  const pusher = new Pusher({ ...config, useTLS: true });
  return createSafePublisher((channel, event, data) => pusher.trigger(channel, event, data));
}