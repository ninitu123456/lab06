import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp, PETITION_ID, TOKENS } from './helpers.js';

let app: ReturnType<typeof buildTestApp>['app'];

beforeEach(() => {
  ({ app } = buildTestApp());
});

const sign = (token: string, id = PETITION_ID) =>
  request(app).post(`/api/v2/petitions/${id}/signatures`).set('Authorization', `Bearer ${token}`);

describe('GET /api/v2/petitions', () => {
  it('is public', async () => {
    const res = await request(app).get('/api/v2/petitions');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { _id: PETITION_ID, title: 'Petition thử nghiệm', description: 'Dữ liệu test', signatureCount: 0, goal: 3 },
    ]);
  });

  it('404 for unknown or malformed ids', async () => {
    expect((await request(app).get('/api/v2/petitions/ffffffffffffffffffffffff')).status).toBe(404);
    expect((await request(app).get('/api/v2/petitions/xyz')).status).toBe(404);
  });
});

describe('POST /api/v2/petitions/:id/signatures', () => {
  it('401 without a token', async () => {
    expect((await request(app).post(`/api/v2/petitions/${PETITION_ID}/signatures`)).status).toBe(401);
  });

  it('counts one signature per user and rejects a second signature with 409', async () => {
    const first = await sign(TOKENS.tu);
    expect(first.status).toBe(201);
    expect(first.body.signatureCount).toBe(1);

    const again = await sign(TOKENS.tu);
    expect(again.status).toBe(409);

    const other = await sign(TOKENS.other);
    expect(other.body.signatureCount).toBe(2);
  });

  it('concurrent double-clicks from the same user produce exactly one signature', async () => {
    const results = await Promise.all(Array.from({ length: 5 }, () => sign(TOKENS.tu)));
    expect(results.filter((res) => res.status === 201)).toHaveLength(1);
    expect(results.filter((res) => res.status === 409)).toHaveLength(4);

    const petition = await request(app).get(`/api/v2/petitions/${PETITION_ID}`);
    expect(petition.body.signatureCount).toBe(1);
  });

  it('404 when signing an unknown petition', async () => {
    expect((await sign(TOKENS.tu, 'ffffffffffffffffffffffff')).status).toBe(404);
    expect((await sign(TOKENS.tu, 'nope')).status).toBe(404);
  });
});

describe('GET /api/v2/petitions/:id/signatures/me', () => {
  it('reports whether the current user has signed', async () => {
    const me = () =>
      request(app).get(`/api/v2/petitions/${PETITION_ID}/signatures/me`).set('Authorization', `Bearer ${TOKENS.tu}`);
    expect((await me()).body).toEqual({ signed: false });
    await sign(TOKENS.tu);
    expect((await me()).body).toEqual({ signed: true });
  });
});