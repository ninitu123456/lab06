import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Page } from '@playwright/test';

export interface CaptionReply {
  write: (piece: string) => void;
  end: () => void;
  /** Cắt kết nối giữa chừng, như khi model lỗi. */
  breakOff: () => void;
  /** Đã bị phía trình duyệt đóng. */
  closedByClient: () => boolean;
}

/**
 * API gợi ý giả nhưng stream qua HTTP thật: route.fulfill của Playwright chỉ trả được nguyên khối,
 * không kiểm tra được chữ hiện dần.
 */
export async function serveCaptions(page: Page, respond: (reply: CaptionReply) => void | Promise<void>) {
  const server = createServer((_req, res) => {
    let closed = false;
    res.on('close', () => {
      closed = !res.writableFinished;
    });
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    void respond({
      write: (piece) => void res.write(piece),
      end: () => void res.end(),
      breakOff: () => void res.destroy(),
      closedByClient: () => closed,
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  await page.route('**/api/v2/captions/suggest', (route) => route.continue({ url: `http://127.0.0.1:${port}/` }));
  return {
    close: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}
