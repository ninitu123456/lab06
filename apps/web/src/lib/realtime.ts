import Pusher from 'pusher-js';
import { env } from './env';

// Một kết nối Pusher (1 WebSocket) dùng chung cho mọi hook real-time (feed, stories).
// Đếm tham chiếu: hook cuối cùng nhả ra thì mới disconnect.
let client: Pusher | null = null;
let refCount = 0;

export interface PusherLease {
  pusher: Pusher;
  release: () => void;
}

export function acquirePusher(): PusherLease {
  if (!client) {
    client = new Pusher(env.VITE_PUSHER_KEY, { cluster: env.VITE_PUSHER_CLUSTER });
  }
  refCount += 1;
  const pusher = client;
  let released = false;

  return {
    pusher,
    release: () => {
      if (released) return; // gọi release 2 lần không làm lệch bộ đếm
      released = true;
      refCount -= 1;
      if (refCount === 0 && client) {
        client.disconnect();
        client = null;
      }
    },
  };
}