import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestDb, type TestDb } from './helpers/pglite.js';
import { createTestApp } from './helpers/testApp.js';

let db: TestDb;
let app: ReturnType<typeof createTestApp>;
const LAT = 19.076, LNG = 72.8777;

const post = (path: string, body: object, token?: string) => {
  let r = request(app).post(path).send(body);
  if (token) r = r.set('Authorization', `Bearer ${token}`);
  return r;
};
const get = (path: string, token: string) => request(app).get(path).set('Authorization', `Bearer ${token}`);
async function reg(handle: string, role: string, trade?: string) {
  const r = await post('/v1/auth/register', { handle, password: 'password123', role, trade });
  expect(r.status).toBe(201);
  return { token: r.body.data.token as string, id: r.body.data.user.id as string };
}

beforeAll(async () => { db = await createTestDb(); app = createTestApp(db.pool); });
afterAll(async () => { await db.close(); });

describe('only-trusted setting filters offers', () => {
  test('new worker gets no offer when resident wants trusted only; trusted worker does', async () => {
    const res = await reg('res_t', 'resident');
    const newbie = await reg('w_new', 'worker', 'plumber');
    const pro = await reg('w_pro', 'worker', 'plumber');
    await db.pool.query('UPDATE "user" SET verified_jobs = 10 WHERE id = $1', [pro.id]);
    for (const u of [res, newbie, pro]) await post('/v1/presence', { lat: LAT, lng: LNG }, u.token);

    const s = await request(app).patch('/v1/auth/settings').set('Authorization', `Bearer ${res.token}`).send({ onlyTrusted: true });
    expect(s.status).toBe(200);
    const job = await post('/v1/jobs', { trade: 'plumber', description: 'Leaky tap' }, res.token);
    expect(job.status).toBe(201);
    const jid = job.body.data.id;
    const a = (await get('/v1/offers', newbie.token)).body.data.find((o: { jobId: string }) => o.jobId === jid);
    const b = (await get('/v1/offers', pro.token)).body.data.find((o: { jobId: string }) => o.jobId === jid);
    expect(a).toBeUndefined();
    expect(b).toBeTruthy();
  });
});

describe('out-of-range: book a past worker', () => {
  test('past worker gets a direct offer at 15% commission; stranger is refused', async () => {
    const res = await reg('res_o', 'resident');
    const w = await reg('w_past', 'worker', 'electrician');
    const stranger = await reg('w_stranger', 'worker', 'electrician');
    await post('/v1/presence', { lat: LAT, lng: LNG }, res.token);
    await post('/v1/presence', { lat: LAT, lng: LNG }, w.token);

    // a finished earlier job between them
    const j = await post('/v1/jobs', { trade: 'electrician', description: 'Fan switch' }, res.token);
    const offer = (await get('/v1/offers', w.token)).body.data.find((o: { jobId: string }) => o.jobId === j.body.data.id);
    const acc = await post(`/v1/offers/${offer.id}/accept`, {}, w.token);
    expect(acc.status).toBe(200);
    await db.pool.query(`UPDATE booking SET state = 'done' WHERE id = $1`, [acc.body.data.bookingId]);

    // worker moves away: no presence update needed, direct offer ignores distance
    const bad = await post(`/v1/jobs/${j.body.data.id}/out-of-range`,
      { trade: 'electrician', description: 'Again', workerId: stranger.id }, res.token);
    expect(bad.status).toBe(404);

    const ok = await post(`/v1/jobs/${j.body.data.id}/out-of-range`,
      { trade: 'electrician', description: 'Again, far away', workerId: w.id }, res.token);
    expect(ok.status).toBe(201);
    const off2 = (await get('/v1/offers', w.token)).body.data.find((o: { jobId: string }) => o.jobId === ok.body.data.id);
    expect(off2).toBeTruthy();
    const acc2 = await post(`/v1/offers/${off2.id}/accept`, {}, w.token);
    expect(acc2.status).toBe(200);
    const { rows } = await db.pool.query('SELECT price_paise, commission_paise, is_out_of_range FROM booking WHERE id = $1', [acc2.body.data.bookingId]);
    expect(rows[0].is_out_of_range).toBe(true);
    expect(Number(rows[0].commission_paise) * 100).toBe(Number(rows[0].price_paise) * 15);
  });
});
