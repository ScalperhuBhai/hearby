/**
 * Private demo neighbourhoods (POST /v1/demo/sandbox): every visitor of the public URL gets their own street,
 * so two judges never see each other's jobs and "New demo neighbourhood" never wipes anyone else.
 */
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createTestDb, type TestDb } from './helpers/pglite.js';
import { createTestApp } from './helpers/testApp.js';
import { purgeSandboxes } from '../src/routes/demo.js';

let db: TestDb;
let app: ReturnType<typeof createTestApp>;

interface Side { token: string; user: { id: string; handle: string; role: string }; lat: number; lng: number }
interface Box { sandbox: string; resident: Side; worker: Side }

const post = (path: string, body: object, token?: string) => {
  let r = request(app).post(path).send(body);
  if (token) r = r.set('Authorization', `Bearer ${token}`);
  return r;
};
const get = (path: string, token: string) => request(app).get(path).set('Authorization', `Bearer ${token}`);
async function sandbox(): Promise<Box> {
  const r = await post('/v1/demo/sandbox', {});
  expect(r.status).toBe(200);
  return r.body.data as Box;
}
async function onAir(s: Side) {
  const r = await post('/v1/presence', { lat: s.lat, lng: s.lng }, s.token);
  expect(r.status).toBe(200);
}

beforeAll(async () => { db = await createTestDb(); app = createTestApp(db.pool); }, 60_000);
afterAll(async () => { await db.close(); });

describe('private demo neighbourhood', () => {
  let a: Box, b: Box;
  beforeAll(async () => { a = await sandbox(); b = await sandbox(); }, 60_000);

  test('each visitor gets clean handles and their own ids', () => {
    expect(a.sandbox).not.toBe(b.sandbox);
    expect(a.resident.user.handle).toBe('ananya_r');
    expect(b.resident.user.handle).toBe('ananya_r');
    expect(a.worker.user.handle).toBe('rajan_plumber');
    expect(a.resident.user.id).not.toBe(b.resident.user.id);
  });

  test('the channel lists only the visitor\'s own neighbours, and the count matches the list', async () => {
    await onAir(a.resident);
    const ch = (await get('/v1/channel', a.resident.token)).body.data;
    const handles = ch.people.map((p: { handle: string }) => p.handle);
    expect(handles).toContain('rajan_plumber');
    expect(new Set(handles).size).toBe(handles.length);           // no duplicates from other sandboxes
    expect(ch.memberCount).toBe(ch.people.length + 1);
  });

  test('trust numbers add up: present-verified jobs equal jobs done', async () => {
    const ch = (await get('/v1/channel', a.resident.token)).body.data;
    const rajan = ch.people.find((p: { handle: string }) => p.handle === 'rajan_plumber');
    expect(rajan.jobs).toBe(15);
    expect(rajan.verifiedJobs).toBe(15);
    expect(rajan.trustLevel).toBe('trusted');
    expect(rajan.rating).toBeGreaterThanOrEqual(1);                // average of the seeded ratings, one decimal
    expect(rajan.rating).toBeLessThanOrEqual(5);
    expect(rajan.rating * 10).toBeCloseTo(Math.round(rajan.rating * 10), 6);
    const neighbour = ch.people.find((p: { role: string }) => p.role === 'resident');
    expect(neighbour.rating).toBeNull();
  });

  test('a job in one sandbox is never offered to the other sandbox\'s worker', async () => {
    await onAir(a.worker); await onAir(b.resident); await onAir(b.worker);
    const job = await post('/v1/jobs', { trade: 'plumber', description: 'Tap leaking under the sink' }, a.resident.token);
    expect(job.status).toBe(201);
    const mine = (await get('/v1/offers', a.worker.token)).body.data;
    const theirs = (await get('/v1/offers', b.worker.token)).body.data;
    expect(mine.some((o: { jobId: string }) => o.jobId === job.body.data.id)).toBe(true);
    expect(theirs.some((o: { jobId: string }) => o.jobId === job.body.data.id)).toBe(false);
  });

  test('demo users cannot be logged into by password, and a real signup can reuse a demo handle', async () => {
    const login = await post('/v1/auth/login', { handle: 'ananya_r', password: 'demo1234' });
    expect(login.status).toBe(401);
    const reg = await post('/v1/auth/register', { handle: 'ananya_r', password: 'password123', role: 'resident' });
    expect(reg.status).toBe(201);
  });

  test('purging one sandbox deletes only its users, jobs and bookings', async () => {
    const count = async (sb: string) => Number((await db.pool.query(
      'SELECT COUNT(*)::int AS n FROM "user" WHERE sandbox = $1', [sb])).rows[0]!['n']);
    expect(await count(a.sandbox)).toBe(18);
    expect(await purgeSandboxes(db.pool, [a.sandbox])).toBe(1);
    expect(await count(a.sandbox)).toBe(0);
    expect(await count(b.sandbox)).toBe(18);
    const left = await db.pool.query(
      'SELECT COUNT(*)::int AS n FROM job j WHERE NOT EXISTS (SELECT 1 FROM "user" u WHERE u.id = j.resident_id)');
    expect(Number(left.rows[0]!['n'])).toBe(0);
    // the other visitor's neighbourhood still works
    const ch = await get('/v1/channel', b.resident.token);
    expect(ch.status).toBe(200);
  });

  test('expired sandboxes are purged by age only', async () => {
    await db.pool.query(`UPDATE "user" SET created_at = now() - interval '2 days' WHERE sandbox = $1`, [b.sandbox]);
    const fresh = await sandbox();
    expect(await purgeSandboxes(db.pool)).toBe(1);
    const n = await db.pool.query('SELECT COUNT(DISTINCT sandbox)::int AS n FROM "user" WHERE sandbox IS NOT NULL');
    expect(Number(n.rows[0]!['n'])).toBe(1);
    expect((await get('/v1/channel', fresh.resident.token)).status).toBe(200);
  });
});
