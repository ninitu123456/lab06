import { test as base, expect, type Page } from '@playwright/test';

export const POSTS = [
  {
    _id: '665f00000000000000000002',
    authorUid: 'uid-2',
    username: 'tanvuu_fan',
    caption: 'Bằng chứng #2 – log trận đấu',
    mediaUrl: 'https://res.cloudinary.com/demo/image/upload/evidence-feed/b.jpg',
    createdAt: '2026-12-12T05:00:00.000Z',
  },
  {
    _id: '665f00000000000000000001',
    authorUid: 'uid-1',
    username: 'himass_witness',
    caption: 'Bằng chứng #1 – trận chung kết',
    mediaUrl: 'https://res.cloudinary.com/demo/image/upload/evidence-feed/a.jpg',
    createdAt: '2026-12-12T04:00:00.000Z',
  },
];

// Story hết hạn năm 2099 -> luôn "còn hạn" khi chạy test.
export const STORIES = [
  {
    _id: '665f0000000000000000a002',
    authorUid: 'uid-2',
    username: 'tanvuu_fan',
    mediaUrl: 'https://res.cloudinary.com/demo/image/upload/evidence-feed/story-b.jpg',
    caption: 'Khởi động trước trận',
    expiresAt: '2099-12-31T00:00:00.000Z',
    createdAt: '2026-12-12T06:00:00.000Z',
  },
  {
    _id: '665f0000000000000000a001',
    authorUid: 'uid-1',
    username: 'himass_witness',
    mediaUrl: 'https://res.cloudinary.com/demo/image/upload/evidence-feed/story-a.jpg',
    expiresAt: '2099-12-31T00:00:00.000Z',
    createdAt: '2026-12-12T05:30:00.000Z',
  },
];

/** Cô lập test khỏi mạng thật: mock REST API, chặn ảnh CDN, chặn Pusher (cả WebSocket lẫn HTTP fallback). */
export async function isolateNetwork(page: Page) {
  await page.route('**/api/v2/posts', (route) => route.fulfill({ json: POSTS }));
  await page.route('**/api/v2/stories', (route) => route.fulfill({ json: STORIES }));
  await page.route('https://res.cloudinary.com/**', (route) => route.fulfill({ status: 204 }));
  await page.route(/pusher\.com/, (route) => route.abort());
  await page.routeWebSocket(/pusher\.com/, (ws) => ws.close());
}

export const test = base.extend<{ isolate: void; consoleErrors: string[] }>({
  // auto: true -> MỌI test đều được cô lập mạng, kể cả test không khai báo fixture này.
  isolate: [
    async ({ page }, provide) => {
      await isolateNetwork(page);
      await provide();
    },
    { auto: true },
  ],
  consoleErrors: async ({ page }, provide) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      // Đề yêu cầu "zero console warnings" -> bắt cả warning lẫn error.
      // Lỗi kết nối Pusher là hệ quả của việc chủ động chặn mạng ở trên -> bỏ qua.
      const relevant = msg.type() === 'error' || msg.type() === 'warning';
      if (relevant && !/pusher|websocket|ERR_FAILED|net::/i.test(msg.text())) errors.push(msg.text());
    });
    page.on('pageerror', (error) => errors.push(error.message));
    await provide(errors);
  },
});

export { expect };