import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { inspect } from 'node:util';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const JPEG = { resource_type: 'image', format: 'jpg', bytes: 2048 };

/**
 * SDK thật của Cloudinary gọi tới một server giả ở máy: kiểm tra đúng cách đọc kết quả và lỗi của SDK.
 * File riêng, không import app ở đầu file: SDK đọc upload_prefix ngay lúc được nạp, nạp sớm hơn thì test gọi ra
 * Cloudinary thật.
 */
describe('lookupImage with the real Cloudinary SDK', () => {
  let server: Server;
  let lookupImage: typeof import('../src/lib/cloudinary.js').lookupImage;
  let reply: { status: number; body: object } | 'never';
  const seen: { url?: string; authorization?: string }[] = [];

  beforeAll(async () => {
    server = createServer((req, res) => {
      seen.push({ url: req.url, authorization: req.headers.authorization });
      if (reply === 'never') return;
      res.writeHead(reply.status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(reply.body));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    vi.stubEnv('CLOUDINARY_URL', `cloudinary://x:y@test-cloud?upload_prefix=http://127.0.0.1:${port}`);
    ({ lookupImage } = await import('../src/lib/cloudinary.js'));
  });
  afterAll(() => {
    vi.unstubAllEnvs();
    server.close();
    server.closeAllConnections();
  });

  it('returns the format and size that Cloudinary measured', async () => {
    reply = { status: 200, body: { public_id: 'evidence-feed/a1b2', ...JPEG, type: 'upload' } };
    await expect(lookupImage('evidence-feed/a1b2')).resolves.toEqual(JPEG);
    expect(seen[0]?.url).toBe('/v1_1/test-cloud/resources/image/upload/evidence-feed%2Fa1b2');
    expect(seen[0]?.authorization).toMatch(/^Basic /);
  });

  it('returns null when the image does not exist', async () => {
    reply = { status: 404, body: { error: { message: 'Resource not found' } } };
    await expect(lookupImage('evidence-feed/missing')).resolves.toBeNull();
  });

  it.each([
    [420, 'Rate Limit Exceeded'],
    [401, 'Invalid credentials'],
  ])('throws on HTTP %i so the caller refuses to save', async (status, message) => {
    reply = { status, body: { error: { message } } };
    const error = await lookupImage('evidence-feed/a1b2').catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain(message);
    // Object lỗi của SDK mang theo "<api key>:<api secret>" trong request_options.auth.
    expect(inspect(error, { depth: 10, showHidden: true })).not.toContain('test-secret-not-real');
  });

  it('gives up when Cloudinary does not answer in time', async () => {
    reply = 'never';
    await expect(lookupImage('evidence-feed/a1b2', 50)).rejects.toThrow('did not answer within 50 ms');
  });
});
