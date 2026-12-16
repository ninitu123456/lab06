import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createAuthGuard } from '../src/middleware/auth.js';
import { createInMemoryPostRepository } from '../src/repositories/postRepository.js';
import { createInMemoryStoryRepository } from '../src/repositories/storyRepository.js';

const MEDIA = 'https://res.cloudinary.com/test-cloud/image/upload/v1/evidence-feed/a.jpg';
const auth = { Authorization: 'Bearer any' };

interface Lookup {
  findByClientRequestId(authorUid: string, clientRequestId: string): Promise<unknown>;
}

/**
 * Giữ `parties` lượt tra cứu đầu tiên cho tới khi tất cả cùng tới: mọi request đều thấy "chưa có bài"
 * rồi mới cùng ghi. Không có rào này thì hai request có thể vô tình chạy nối tiếp và test không chứng minh gì.
 */
function holdFirstLookups<T extends Lookup>(repo: T, parties: number): T {
  let arrived = 0;
  let open = () => {};
  const allArrived = new Promise<void>((resolve) => {
    open = resolve;
  });
  const find = repo.findByClientRequestId.bind(repo);
  return Object.assign(repo, {
    async findByClientRequestId(authorUid: string, clientRequestId: string) {
      arrived += 1;
      if (arrived > parties) return find(authorUid, clientRequestId);
      const result = await find(authorUid, clientRequestId);
      if (arrived === parties) open();
      await allArrived;
      return result;
    },
  });
}

function setup(parties: number) {
  const publish = vi.fn(async () => {});
  const app = createApp({
    authGuard: createAuthGuard(async () => ({ uid: 'uid-tu', name: 'tu_test' })),
    resolveUsername: async () => 'tu_test',
    publishInserted: publish,
    publishStoryInserted: publish,
    verifyUploadedImage: async () => {},
    postRepo: parties > 1 ? holdFirstLookups(createInMemoryPostRepository(), parties) : createInMemoryPostRepository(),
    storyRepo: parties > 1 ? holdFirstLookups(createInMemoryStoryRepository(), parties) : createInMemoryStoryRepository(),
  });
  return { app, publish };
}

describe.each(['/api/v2/posts', '/api/v2/stories'])('idempotent replay on %s', (route) => {
  it('marks only the replay with Idempotent-Replayed and returns the original body', async () => {
    const { app, publish } = setup(1);
    const clientRequestId = randomUUID();
    const first = await request(app).post(route).set(auth).send({ caption: 'Bản gốc', mediaUrl: MEDIA, clientRequestId });
    const replay = await request(app).post(route).set(auth).send({ caption: 'Bản sửa', mediaUrl: MEDIA, clientRequestId });

    expect(first.status).toBe(201);
    expect(first.headers['idempotent-replayed']).toBeUndefined();
    expect(replay.status).toBe(200);
    expect(replay.headers['idempotent-replayed']).toBe('true');
    expect(replay.body).toEqual(first.body); // nội dung đã lưu, không phải nội dung của request lặp
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it.each([2, 5])('%i simultaneous requests with one clientRequestId create one document', async (parties) => {
    const { app, publish } = setup(parties);
    const body = { caption: 'Bấm dồn dập', mediaUrl: MEDIA, clientRequestId: randomUUID() };
    const responses = await Promise.all(
      Array.from({ length: parties }, () => request(app).post(route).set(auth).send(body)),
    );

    expect(responses.map((res) => res.status).sort()).toEqual([...Array(parties - 1).fill(200), 201]);
    expect(new Set(responses.map((res) => res.body._id)).size).toBe(1);
    expect(responses.filter((res) => res.headers['idempotent-replayed'] === 'true')).toHaveLength(parties - 1);
    expect((await request(app).get(route)).body).toHaveLength(1);
    expect(publish).toHaveBeenCalledTimes(1);
  });
});
