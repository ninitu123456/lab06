import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createAuthGuard, type AuthUser } from '../src/middleware/auth.js';
import { createInMemoryPostRepository } from '../src/repositories/postRepository.js';
import { createInMemoryUserRepository, type UserRepository } from '../src/repositories/userRepository.js';

const MEDIA = 'https://res.cloudinary.com/test-cloud/image/upload/v1/evidence-feed/a.jpg';

function setup(userRepo: UserRepository | undefined = createInMemoryUserRepository()) {
  let tokenUser: AuthUser = { uid: 'uid-tu', email: 'tu@example.com', name: 'tu_test' };
  const app = createApp({
    authGuard: createAuthGuard(async (token) => {
      if (token !== 'good') throw new Error('invalid');
      return tokenUser;
    }),
    resolveUsername: async () => 'tu_test',
    publishInserted: async () => {},
    publishStoryInserted: async () => {},
    verifyUploadedImage: async () => {},
    postRepo: createInMemoryPostRepository(),
    userRepo,
  });
  const post = (token = 'good') =>
    request(app).post('/api/v2/posts').set('Authorization', `Bearer ${token}`).send({ caption: 'x', mediaUrl: MEDIA });
  return { post, setUser: (user: AuthUser) => (tokenUser = user) };
}

afterEach(() => vi.restoreAllMocks());

describe('user sync on authentication', () => {
  it('writes the user once, then only when the profile changes', async () => {
    const repo = createInMemoryUserRepository();
    const upsert = vi.spyOn(repo, 'upsertFromAuth');
    const { post, setUser } = setup(repo);
    expect((await post()).status).toBe(201);
    expect((await post()).status).toBe(201);
    expect(upsert).toHaveBeenCalledTimes(1);

    setUser({ uid: 'uid-tu', email: 'tu@example.com', name: 'tên mới' });
    await post();
    expect(upsert).toHaveBeenCalledTimes(2);
  });

  it('never creates a user for a rejected token', async () => {
    const repo = createInMemoryUserRepository();
    const upsert = vi.spyOn(repo, 'upsertFromAuth');
    expect((await setup(repo).post('bad')).status).toBe(401);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('keeps posting available when PostgreSQL is down, and does not retry on every request', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const upsertFromAuth = vi.fn(async () => Promise.reject(new Error('connection refused')));
    const { post } = setup({ ...createInMemoryUserRepository(), upsertFromAuth });
    expect((await post()).status).toBe(201);
    expect((await post()).status).toBe(201);
    expect(upsertFromAuth).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledTimes(1);
  });
});
