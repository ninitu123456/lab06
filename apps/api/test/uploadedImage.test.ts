import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createImageVerifier, createPublicIdParser, type LookupImage, type StoredImage } from '../src/lib/uploadedImage.js';
import { createAuthGuard } from '../src/middleware/auth.js';
import { createInMemoryPostRepository } from '../src/repositories/postRepository.js';
import { createInMemoryStoryRepository } from '../src/repositories/storyRepository.js';

const toPublicId = createPublicIdParser('test-cloud', 'evidence-feed');
const UPLOADED = 'https://res.cloudinary.com/test-cloud/image/upload/v1765000000/evidence-feed/a1b2.jpg';
const JPEG: StoredImage = { resource_type: 'image', format: 'jpg', bytes: 2048 };

function setup(lookup: LookupImage) {
  const lookupSpy = vi.fn(lookup);
  const postRepo = createInMemoryPostRepository();
  const app = createApp({
    authGuard: createAuthGuard(async () => ({ uid: 'uid-1', name: 'tu_test' })),
    resolveUsername: async () => 'tu_test',
    publishInserted: async () => {},
    publishStoryInserted: async () => {},
    verifyUploadedImage: createImageVerifier(toPublicId, lookupSpy),
    postRepo,
    storyRepo: createInMemoryStoryRepository(),
  });
  const create = (kind: 'posts' | 'stories', mediaUrl: string, clientRequestId?: string) =>
    request(app).post(`/api/v2/${kind}`).set('Authorization', 'Bearer x').send({ caption: 'Bằng chứng', mediaUrl, clientRequestId });
  return { create, lookupSpy, postRepo };
}

describe('public_id of an uploaded image', () => {
  it.each([
    [UPLOADED, 'evidence-feed/a1b2'],
    ['https://res.cloudinary.com/test-cloud/image/upload/evidence-feed/a_b-c.webp', 'evidence-feed/a_b-c'],
  ])('is read from %s', (url, publicId) => {
    expect(toPublicId(url)).toBe(publicId);
  });

  it.each([
    ['another account', 'https://res.cloudinary.com/other/image/upload/v1/evidence-feed/a.jpg'],
    ['another folder', 'https://res.cloudinary.com/test-cloud/image/upload/v1/private/a.jpg'],
    ['a raw file', 'https://res.cloudinary.com/test-cloud/raw/upload/v1/evidence-feed/a.exe'],
    ['an overlay that pulls in another site', 'https://res.cloudinary.com/test-cloud/image/upload/l_fetch:aHR0cHM6Ly9ldmls/evidence-feed/a.jpg'],
    ['an SVG', 'https://res.cloudinary.com/test-cloud/image/upload/v1/evidence-feed/a.svg'],
    ['a query string', `${UPLOADED}?x=1`],
    ['a path that climbs out of the folder', 'https://res.cloudinary.com/test-cloud/image/upload/v1/evidence-feed/../a.jpg'],
    ['a look-alike host', 'https://res.cloudinary.com.evil.example/test-cloud/image/upload/v1/evidence-feed/a.jpg'],
  ])('is refused for %s', (_name, url) => {
    expect(toPublicId(url)).toBeNull();
  });
});

describe.each(['posts', 'stories'] as const)('POST /api/v2/%s checks the stored image', (kind) => {
  it('saves when Cloudinary says it is a real image', async () => {
    const { create, lookupSpy } = setup(async () => JPEG);
    expect((await create(kind, UPLOADED)).status).toBe(201);
    expect(lookupSpy).toHaveBeenCalledExactlyOnceWith('evidence-feed/a1b2');
  });

  it.each([
    ['is another format', { ...JPEG, format: 'svg' }, 'not a JPEG, PNG or WebP'],
    ['is not an image', { ...JPEG, resource_type: 'raw' }, 'not a JPEG, PNG or WebP'],
    ['is larger than the size declared when signing', { ...JPEG, bytes: 5 * 1024 * 1024 + 1 }, 'larger than 5MB'],
    ['was never uploaded', null, 'not uploaded'],
  ])('400 when the file %s', async (_name, stored, message) => {
    const { create, postRepo } = setup(async () => stored);
    const res = await create(kind, UPLOADED);
    expect(res.status).toBe(400);
    expect(res.body.error).toContain(message);
    expect(await postRepo.listLatest(20)).toEqual([]);
  });

  it('503 and nothing saved when Cloudinary does not answer', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { create, postRepo } = setup(() => Promise.reject(new Error('timeout')));
    const res = await create(kind, UPLOADED);
    log.mockRestore();
    expect(res.status).toBe(503);
    expect(await postRepo.listLatest(20)).toEqual([]);
  });

  it('does not ask Cloudinary about a URL from elsewhere, nor again for a repeated request', async () => {
    const { create, lookupSpy } = setup(async () => JPEG);
    expect((await create(kind, 'https://evil.example/a.jpg')).status).toBe(400);
    expect(lookupSpy).not.toHaveBeenCalled();

    const clientRequestId = randomUUID();
    expect((await create(kind, UPLOADED, clientRequestId)).status).toBe(201);
    expect((await create(kind, UPLOADED, clientRequestId)).status).toBe(200);
    expect(lookupSpy).toHaveBeenCalledTimes(1);
  });
});
