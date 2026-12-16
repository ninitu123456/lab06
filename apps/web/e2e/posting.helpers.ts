import { expect, type Page, type WebSocketRoute } from '@playwright/test';
import { POSTS, STORIES } from './fixtures';

/** Người dùng giả: Firebase Auth bị mock hoàn toàn, không có tài khoản thật nào. */
export const USER = { uid: 'uid-e2e', email: 'e2e@example.com', displayName: 'e2e_reporter' };

const CORS = { 'access-control-allow-origin': '*' };
const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

/** JWT giả, ghép lúc chạy (AGENTS.md mục 5): không có chữ ký hợp lệ, chỉ đủ cho SDK đọc. */
function fakeIdToken(): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  return [encode({ alg: 'none' }), encode({ sub: USER.uid, iat: now, exp: now + 3600 }), 'sig'].join('.');
}

/** Cổng điều khiển: request dừng ở đây cho tới khi test gọi open(). */
export function createGate() {
  let open = () => {};
  const wait = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { wait, open };
}

interface AuthOptions {
  /** Token hết hạn ngay -> mỗi getIdToken() phải gọi mạng để làm mới, và chờ ở cổng này. */
  refreshGate?: Promise<void>;
}

export async function mockFirebaseAuth(page: Page, { refreshGate }: AuthOptions = {}) {
  const idToken = fakeIdToken();
  const expiresIn = refreshGate ? '1' : '3600';
  const account = { localId: USER.uid, email: USER.email, displayName: USER.displayName };

  await page.route(/identitytoolkit\.googleapis\.com/, (route) => {
    const json = route.request().url().includes('accounts:lookup')
      ? { users: [account] }
      : { ...account, idToken, refreshToken: 'e2e-refresh', expiresIn };
    return route.fulfill({ json, headers: CORS });
  });
  await page.route(/securetoken\.googleapis\.com/, async (route) => {
    // Chỉ giữ lần làm mới do getIdToken() của form gây ra, không giữ lúc đăng nhập.
    if (signedIn.has(page)) await refreshGate;
    await route.fulfill({
      json: { access_token: idToken, id_token: idToken, refresh_token: 'e2e-refresh', expires_in: expiresIn },
      headers: CORS,
    });
  });
}

const signedIn = new WeakSet<Page>();

export async function signIn(page: Page) {
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  const dialog = page.getByRole('dialog', { name: 'Đăng nhập' });
  await dialog.getByLabel('Email').fill(USER.email);
  await dialog.getByLabel('Mật khẩu').fill('e2e-password');
  await dialog.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page.getByText(`Xin chào, ${USER.displayName}`)).toBeVisible();
  signedIn.add(page);
}

/** Bước 1 + 2 của pipeline: chữ ký giả và Cloudinary giả (chờ ở cổng nếu có). */
export async function mockUpload(page: Page, uploadGate?: Promise<void>) {
  await page.route('**/api/v2/media/sign', (route) =>
    route.fulfill({
      json: {
        cloudName: 'demo',
        apiKey: 'e2e-placeholder',
        timestamp: 1_765_000_000,
        signature: 'a'.repeat(40),
        folder: 'evidence-feed',
        allowedFormats: 'jpg,png,webp',
        ttl: 3600,
      },
    }),
  );
  await page.route(/api\.cloudinary\.com/, async (route) => {
    await uploadGate;
    await route.fulfill({
      json: {
        public_id: 'evidence-feed/e2e',
        secure_url: 'https://res.cloudinary.com/demo/image/upload/evidence-feed/e2e.png',
        bytes: PNG_1PX.length,
        format: 'png',
      },
      headers: CORS,
    });
  });
}

interface CreateBody {
  caption?: string;
  mediaUrl: string;
  clientRequestId: string;
}

interface CreateOptions {
  /** Các lần gọi (bắt đầu từ 1) mà server ĐÃ lưu nhưng client nhận 500. */
  failAfterSave?: number[];
  /** Các lần gọi mà server ĐÃ lưu nhưng response không bao giờ tới (kết nối TCP rớt giữa chừng). */
  hangAfterSave?: number[];
  responseGate?: Promise<void>;
  onSaved?: (record: object) => void;
}

/** Server giả có idempotency như apps/api: cùng clientRequestId -> trả lại document cũ (200). */
export async function mockCreate(page: Page, kind: 'posts' | 'stories', options: CreateOptions = {}) {
  const saved = new Map<string, object>();
  const bodies: CreateBody[] = [];
  await page.route(`**/api/v2/${kind}`, async (route) => {
    if (route.request().method() !== 'POST') {
      await route.fulfill({ json: kind === 'posts' ? POSTS : STORIES });
      return;
    }
    const body = route.request().postDataJSON() as CreateBody;
    bodies.push(body);
    const call = bodies.length;
    const existing = saved.get(body.clientRequestId);
    const record = existing ?? {
      ...body,
      _id: `665f0000000000000000b00${saved.size + 1}`,
      authorUid: USER.uid,
      username: USER.displayName,
      createdAt: '2026-12-16T08:00:00.000Z',
      expiresAt: '2099-12-31T00:00:00.000Z',
    };
    if (!existing) {
      saved.set(body.clientRequestId, record);
      options.onSaved?.(record);
    }
    await options.responseGate;
    if (options.hangAfterSave?.includes(call)) return; // không fulfill, không abort
    if (options.failAfterSave?.includes(call)) {
      await route.fulfill({ status: 500, json: { error: 'Internal Server Error' } });
      return;
    }
    await route.fulfill({
      status: existing ? 200 : 201,
      json: record,
      headers: existing ? { 'Idempotent-Replayed': 'true' } : {},
    });
  });
  return { saved, bodies };
}

/** Pusher giả qua WebSocket: nói đúng giao thức (connection_established, subscribe, event). */
export async function mockPusher(page: Page) {
  const sockets = new Map<WebSocketRoute, Set<string>>();
  await page.routeWebSocket(/pusher\.com/, (ws) => {
    const channels = new Set<string>();
    sockets.set(ws, channels);
    ws.onMessage((raw) => {
      const message = JSON.parse(String(raw)) as { event: string; data?: { channel?: string } };
      const channel = message.data?.channel;
      if (message.event !== 'pusher:subscribe' || !channel) return;
      channels.add(channel);
      ws.send(JSON.stringify({ event: 'pusher_internal:subscription_succeeded', channel, data: '{}' }));
    });
    ws.onClose(() => {
      sockets.delete(ws);
    });
    ws.send(
      JSON.stringify({
        event: 'pusher:connection_established',
        data: JSON.stringify({ socket_id: '1.1', activity_timeout: 120 }),
      }),
    );
  });
  const listeners = (channel: string) => [...sockets].filter(([, channels]) => channels.has(channel));
  return {
    subscribers: (channel: string) => listeners(channel).length,
    publish: (channel: string, data: object) => {
      for (const [ws] of listeners(channel)) {
        ws.send(JSON.stringify({ event: 'inserted', channel, data: JSON.stringify(data) }));
      }
    },
  };
}

export const IMAGE_FILE = { name: 'evidence.png', mimeType: 'image/png', buffer: PNG_1PX };
