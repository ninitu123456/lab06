import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { DOSSIER_CHANNEL } from '../src/routes/dossiers.js';
import { buildTestApp, TOKENS, type PublishedEvent } from './helpers.js';

let app: ReturnType<typeof buildTestApp>['app'];
let published: PublishedEvent[];

beforeEach(() => {
  ({ app, published } = buildTestApp());
});

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const createDossier = (body: object, token: string = TOKENS.tu) =>
  request(app).post('/api/v2/dossiers').set(auth(token)).send(body);

const EVIDENCE = {
  id: 's3t-pulse/images/proof1',
  label: 'Ảnh chụp bảng tỉ số',
  mediaUrl: 'https://res.cloudinary.com/test-cloud/image/upload/v1/s3t-pulse/images/proof1.jpg',
};

describe('GET /api/v2/dossiers', () => {
  it('is public and starts empty', async () => {
    const res = await request(app).get('/api/v2/dossiers');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('filters by status and rejects unknown statuses', async () => {
    await createDossier({ title: 'Hồ sơ mở' });
    await createDossier({ title: 'Hồ sơ đã xác minh', status: 'verified' });

    const verified = await request(app).get('/api/v2/dossiers?status=verified');
    expect(verified.body).toHaveLength(1);
    expect(verified.body[0].title).toBe('Hồ sơ đã xác minh');
    expect((await request(app).get('/api/v2/dossiers?status=bogus')).status).toBe(400);
  });
});

describe('POST /api/v2/dossiers', () => {
  it('401 without a token', async () => {
    expect((await request(app).post('/api/v2/dossiers').send({ title: 'Không token' })).status).toBe(401);
  });

  it('creates with defaults, takes authorUid from the token and publishes an event', async () => {
    const res = await createDossier({ title: '  Trận chung kết  ', evidence: [EVIDENCE] });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      title: 'Trận chung kết',
      summary: '',
      status: 'open',
      authorUid: 'uid-tu',
      evidence: [EVIDENCE],
    });
    expect(res.body._id).toMatch(/^[a-f0-9]{24}$/);
    expect(published).toEqual([{ channel: DOSSIER_CHANNEL, event: 'dossier.created', data: { id: res.body._id } }]);
  });

  it('400 when the client tries to set authorUid (mass assignment)', async () => {
    const res = await createDossier({ title: 'Giả mạo tác giả', authorUid: 'uid-other' });
    expect(res.status).toBe(400);
  });

  it('400 for a too-short title and for evidence outside Cloudinary', async () => {
    expect((await createDossier({ title: 'ab' })).status).toBe(400);
    const res = await createDossier({
      title: 'Bằng chứng lạ',
      evidence: [{ ...EVIDENCE, mediaUrl: 'https://evil.example.com/x.jpg' }],
    });
    expect(res.status).toBe(400);
  });
});

describe('GET /api/v2/dossiers/:id', () => {
  it('returns the dossier, and 404 for unknown or malformed ids', async () => {
    const created = await createDossier({ title: 'Hồ sơ chi tiết' });
    const res = await request(app).get(`/api/v2/dossiers/${created.body._id}`);
    expect(res.status).toBe(200);
    expect(res.body.title).toBe('Hồ sơ chi tiết');

    expect((await request(app).get('/api/v2/dossiers/ffffffffffffffffffffffff')).status).toBe(404);
    expect((await request(app).get('/api/v2/dossiers/not-an-id')).status).toBe(404);
  });
});

describe('PATCH /api/v2/dossiers/:id', () => {
  it('lets the author update and publishes an event', async () => {
    const created = await createDossier({ title: 'Cần xác minh' });
    const res = await request(app)
      .patch(`/api/v2/dossiers/${created.body._id}`)
      .set(auth(TOKENS.tu))
      .send({ status: 'verified' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'verified', title: 'Cần xác minh' });
    expect(published.at(-1)?.event).toBe('dossier.updated');
  });

  it('403 for someone else, 400 for an empty patch', async () => {
    const created = await createDossier({ title: 'Của Tú' });
    const url = `/api/v2/dossiers/${created.body._id}`;
    expect((await request(app).patch(url).set(auth(TOKENS.other)).send({ title: 'Chiếm quyền' })).status).toBe(403);
    expect((await request(app).patch(url).set(auth(TOKENS.tu)).send({})).status).toBe(400);
  });
});

describe('DELETE /api/v2/dossiers/:id', () => {
  it('403 for someone else, then the author deletes it', async () => {
    const created = await createDossier({ title: 'Sẽ bị xoá' });
    const url = `/api/v2/dossiers/${created.body._id}`;

    expect((await request(app).delete(url).set(auth(TOKENS.other))).status).toBe(403);

    const res = await request(app).delete(url).set(auth(TOKENS.tu));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, id: created.body._id });
    expect((await request(app).get(url)).status).toBe(404);
    expect(published.at(-1)?.event).toBe('dossier.deleted');
  });
});