import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createAuthGuard } from '../src/middleware/auth.js';
import { createInMemoryPostRepository } from '../src/repositories/postRepository.js';
import { createInMemoryStoryRepository } from '../src/repositories/storyRepository.js';

// Pusher sập: document ĐÃ lưu thì client phải nhận 201, không phải 500
// (500 khiến người dùng bấm lại và tạo bài trùng).
const pusherDown = async () => {
  throw new Error('pusher unavailable');
};

function setup() {
  return createApp({
    authGuard: createAuthGuard(async () => ({ uid: 'uid-tu', name: 'tu_test' })),
    resolveUsername: async () => 'tu_test',
    publishInserted: pusherDown,
    publishStoryInserted: pusherDown,
    verifyUploadedImage: async () => {},
    postRepo: createInMemoryPostRepository(),
    storyRepo: createInMemoryStoryRepository(),
  });
}

afterEach(() => vi.restoreAllMocks());

describe('real-time publish failure', () => {
  it.each(['/api/v2/posts', '/api/v2/stories'])('%s still answers 201 and keeps the document', async (route) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = setup();
    const res = await request(app)
      .post(route)
      .set('Authorization', 'Bearer any')
      .send({
        caption: 'Pusher đang sập',
        mediaUrl: 'https://res.cloudinary.com/test-cloud/image/upload/v1/evidence-feed/a.jpg',
        clientRequestId: randomUUID(),
      });

    expect(res.status).toBe(201);
    expect((await request(app).get(route)).body).toHaveLength(1);
    expect(log).toHaveBeenCalledTimes(1); // lỗi vẫn được ghi log, không bị nuốt
  });
});
