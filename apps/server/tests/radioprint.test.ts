import { describe, test, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { buildPrint, encodeChirp, decodeChirp } from '@hearby/shared';
import { createTestDb, type TestDb } from './helpers/pglite.js';
import { createTestApp } from './helpers/testApp.js';
import { resetMisses } from '../src/radio/radio.js';

let db: TestDb;
let app: ReturnType<typeof createTestApp>;
const LAT = 19.076, LNG = 72.8777;
let n = 0;

const post = (path: string, body: object, token?: string) => {
  let r = request(app).post(path).send(body);
  if (token) r = r.set('Authorization', `Bearer ${token}`);
  return r;
};
const get = (path: string, token: string) => request(app).get(path).set('Authorization', `Bearer ${token}`);
async function reg(prefix: string, role: string, trade?: string) {
  const r = await post('/v1/auth/register', { handle: `${prefix}_${++n}`, password: 'password123', role, trade });
  expect(r.status).toBe(201);
  return { token: r.body.data.token as string, id: r.body.data.user.id as string, handle: r.body.data.user.handle as string };
}

const SKY_A = [
  { kind: 'wifi' as const, id: 'a4:2b:b0:11:22:33', rssi: -45 },
  { kind: 'wifi' as const, id: 'a4:2b:b0:11:22:34', rssi: -55 },
  { kind: 'wifi' as const, id: '10:fe:ed:01:02:03', rssi: -60 },
  { kind: 'cell' as const, id: '404-10-5521-90210', rssi: -80 },
];
const SKY_B = [{ kind: 'wifi' as const, id: 'de:ad:be:ef:00:01', rssi: -50 }, { kind: 'cell' as const, id: '404-10-9999-1', rssi: -85 }];

/** A distinct radio sky per tag so tests do not see each other's prints. */
function sky(tag: number) {
  const h = (i: number) => `${(tag * 16 + i).toString(16).padStart(2, '0')}:aa:bb:cc:dd:${i.toString(16).padStart(2, '0')}`;
  return [-45, -55, -60, -70].map((rssi, i) => ({ kind: 'wifi' as const, id: h(i), rssi }));
}

async function upload(token: string, sky: typeof SKY_A) {
  const ep = (await get('/v1/radio/epoch', token)).body.data;
  const entries = buildPrint(ep.epochKey, sky);
  return post('/v1/radio/print', { epoch: ep.epoch, entries }, token);
}

beforeAll(async () => { db = await createTestDb(); app = createTestApp(db.pool); });
afterAll(async () => { await db.close(); });
beforeEach(() => resetMisses());

describe('epoch', () => {
  test('requires auth, same key for everyone, 15-minute window', async () => {
    expect((await request(app).get('/v1/radio/epoch')).status).toBe(401);
    const a = await reg('ep', 'resident'), b = await reg('ep', 'worker', 'plumber');
    const ea = (await get('/v1/radio/epoch', a.token)).body.data;
    const eb = (await get('/v1/radio/epoch', b.token)).body.data;
    expect(ea.epochKey).toBe(eb.epochKey);
    expect(ea.epochKey).toMatch(/^[0-9a-f]{64}$/);
    expect(new Date(ea.expiresAt).getTime() - new Date(ea.startsAt).getTime()).toBe(15 * 60 * 1000);
  });
});

describe('print upload and privacy', () => {
  test('accepts a hashed print and echoes no tokens', async () => {
    const u = await reg('up', 'resident');
    const r = await upload(u.token, SKY_A);
    expect(r.status).toBe(200);
    expect(r.body.data.accepted).toBe(4);
    expect(JSON.stringify(r.body)).not.toMatch(/[0-9a-f]{16}/);
  });

  test.each([
    ['colon MAC', 'a4:2b:b0:11:22:33'],
    ['dash MAC', 'A4-2B-B0-11-22-33'],
    ['plain MAC', 'a42bb0112233'],
    ['cell id', '404-10-5521-90210'],
    ['numeric cell', '90210'],
  ])('rejects raw %s and stores nothing', async (_n, raw) => {
    const u = await reg('raw', 'resident');
    const ep = (await get('/v1/radio/epoch', u.token)).body.data;
    const r = await post('/v1/radio/print', { epoch: ep.epoch, entries: [{ k: 'wifi', h: raw, rssi: -50 }] }, u.token);
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('RAW_ID_REJECTED');
    const { rows } = await db.pool.query('SELECT 1 FROM radio_print WHERE user_id = $1', [u.id]);
    expect(rows).toHaveLength(0);
  });

  test('rejects a raw id hidden in an extra field, unknown fields, bad tokens and stale epochs', async () => {
    const u = await reg('bad', 'resident');
    const ep = (await get('/v1/radio/epoch', u.token)).body.data;
    const ok = { k: 'wifi', h: '0123456789abcdef', rssi: -50 };
    const hidden = await post('/v1/radio/print', { epoch: ep.epoch, entries: [{ ...ok, bssid: 'a4:2b:b0:11:22:33' }] }, u.token);
    expect(hidden.body.error.code).toBe('RAW_ID_REJECTED');
    const extra = await post('/v1/radio/print', { epoch: ep.epoch, entries: [{ ...ok, ssid: 'HomeWifi' }] }, u.token);
    expect(extra.status).toBe(422);
    const short = await post('/v1/radio/print', { epoch: ep.epoch, entries: [{ ...ok, h: 'abc' }] }, u.token);
    expect(short.status).toBe(422);
    const stale = await post('/v1/radio/print', { epoch: ep.epoch - 1, entries: [ok] }, u.token);
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe('EPOCH_STALE');
    expect((await post('/v1/radio/print', { epoch: ep.epoch, entries: [ok] })).status).toBe(401);
  });

  test('stored rows hold hashes only (no raw id, no coordinates)', async () => {
    const u = await reg('store', 'resident');
    await upload(u.token, SKY_A);
    const { rows } = await db.pool.query('SELECT * FROM radio_print WHERE user_id = $1', [u.id]);
    const dump = JSON.stringify(rows);
    expect(dump).not.toMatch(/a4:2b|10:fe|404-10|5521|90210|ssid|bssid|lat|lng/i);
    expect(Object.keys(rows[0]!).sort()).toEqual(['created_at', 'entries', 'epoch', 'user_id']);
    for (const e of JSON.parse(typeof rows[0]!['entries'] === 'string' ? (rows[0]!['entries'] as string) : JSON.stringify(rows[0]!['entries']))) {
      expect(e.h).toMatch(/^[0-9a-f]{16}$/);
    }
  });

  test('prints expire after 15 minutes', async () => {
    const a = await reg('exp', 'resident'), b = await reg('exp', 'worker', 'plumber');
    for (const u of [a, b]) await post('/v1/presence', { lat: LAT, lng: LNG + 0.01 * (n % 5) }, u.token);
    await upload(a.token, sky(4)); await upload(b.token, sky(4));
    const near = async () => (await get('/v1/channel', a.token)).body.data.people.find((p: { handle: string }) => p.handle === b.handle);
    expect((await near())?.radioConfirmed).toBe(true);
    await db.pool.query(`UPDATE radio_print SET created_at = now() - interval '16 minutes' WHERE user_id = $1`, [b.id]);
    const after = await near();
    expect(after?.radioConfirmed ?? false).toBe(false);
  });
});

describe('channel ranking', () => {
  test('radio neighbours come first, flagged, with no scores, ids or coordinates', async () => {
    const me = await reg('rk_me', 'resident');
    const near = await reg('rk_gps', 'worker', 'plumber');   // GPS-near only
    const radioNb = await reg('rk_radio', 'worker', 'electrician'); // radio neighbour, GPS a bit further
    const far = await reg('rk_far', 'worker', 'carpenter');  // different radio sky
    const LNG2 = LNG + 0.5;  // isolate this test geographically
    await post('/v1/presence', { lat: LAT, lng: LNG2 }, me.token);
    await post('/v1/presence', { lat: LAT, lng: LNG2 + 0.00005 }, near.token);
    await post('/v1/presence', { lat: LAT, lng: LNG2 + 0.0009 }, radioNb.token);
    await post('/v1/presence', { lat: LAT, lng: LNG2 + 0.0004 }, far.token);
    await upload(me.token, sky(1)); await upload(radioNb.token, sky(1)); await upload(far.token, sky(2));

    const r = await get('/v1/channel', me.token);
    expect(r.status).toBe(200);
    const people = r.body.data.people as Array<Record<string, unknown>>;
    expect(people[0]!['handle']).toBe(radioNb.handle);
    expect(people[0]!['radioConfirmed']).toBe(true);
    expect(people[0]!['radioLevel']).toBe('building');
    const rest = people.slice(1);
    expect(rest.every((p) => p['radioConfirmed'] === false && p['radioLevel'] === null)).toBe(true);
    const text = JSON.stringify(r.body);
    expect(text).not.toMatch(/score|bssid|"lat"|"lng"|[0-9a-f]{16}/i);
  });

  test('radio neighbour with no GPS nearby is still listed (indoors)', async () => {
    const me = await reg('in_me', 'resident'), nb = await reg('in_nb', 'worker', 'plumber');
    await post('/v1/presence', { lat: LAT + 1, lng: LNG }, me.token);
    await post('/v1/presence', { lat: LAT + 2, lng: LNG }, nb.token);  // GPS says far away
    await upload(me.token, sky(3)); await upload(nb.token, sky(3));
    const people = (await get('/v1/channel', me.token)).body.data.people as Array<Record<string, unknown>>;
    const p = people.find((x) => x['handle'] === nb.handle);
    expect(p?.['radioConfirmed']).toBe(true);
    expect(['~20 m', '~40 m']).toContain(p?.['distanceBand']);
  });
});

describe('proof of presence (server verified)', () => {
  async function booking() {
    const res = await reg('pp_r', 'resident'), w = await reg('pp_w', 'worker', 'plumber');
    await post('/v1/presence', { lat: LAT + 3, lng: LNG }, res.token);
    await post('/v1/presence', { lat: LAT + 3, lng: LNG + 0.0001 }, w.token);
    const job = await post('/v1/jobs', { trade: 'plumber', description: 'Leaky tap' }, res.token);
    expect(job.status).toBe(201);
    const offers = (await get('/v1/offers', w.token)).body.data;
    const o = offers.find((x: { jobId: string }) => x.jobId === job.body.data.id);
    const acc = await post(`/v1/offers/${o.id}/accept`, {}, w.token);
    expect(acc.status).toBe(200);
    const bid = acc.body.data.bookingId ?? acc.body.data.id;
    const otw = await post(`/v1/bookings/${bid}/events`, { action: 'on_the_way' }, w.token);
    expect(otw.status).toBe(200);
    return { res, w, bid: bid as string };
  }

  test('radio: needs a matching pair, records strength 1.0', async () => {
    const { res, w, bid } = await booking();
    expect((await post(`/v1/bookings/${bid}/arrive-proof`, { method: 'radio' }, w.token)).body.error.code).toBe('NO_RADIO_MATCH');
    await upload(res.token, sky(5)); await upload(w.token, sky(6));
    expect((await post(`/v1/bookings/${bid}/arrive-proof`, { method: 'radio' }, w.token)).status).toBe(422);
    await upload(w.token, sky(5));
    const ok = await post(`/v1/bookings/${bid}/arrive-proof`, { method: 'radio', strength: 0.01 }, w.token);
    expect(ok.status).toBe(200);
    expect(ok.body.data).toMatchObject({ method: 'radio', strength: 1 });
    const { rows } = await db.pool.query('SELECT method FROM presence_proof WHERE booking_id = $1', [bid]);
    expect(rows[0]!['method']).toBe('radio');
  });

  test('sound: one-time hear code, resident confirms, strength 0.7, no reuse', async () => {
    const { res, w, bid } = await booking();
    expect((await get(`/v1/bookings/${bid}/hear-code`, res.token)).status).toBe(403);
    const hc = (await get(`/v1/bookings/${bid}/hear-code`, w.token)).body.data;
    expect(hc.code).toMatch(/^[0-9a-f]{6}$/);
    // the code survives a real chirp round trip
    expect(decodeChirp(encodeChirp(hc.code, 48000, { padS: 0.1 }), 48000)).toBe(hc.code);
    const stored = await db.pool.query('SELECT code_hash FROM hear_code WHERE booking_id = $1', [bid]);
    expect(JSON.stringify(stored.rows)).not.toContain(hc.code);
    expect((await post(`/v1/bookings/${bid}/arrive-proof`, { method: 'sound', code: '000000' }, res.token)).status).toBe(422);
    expect((await post(`/v1/bookings/${bid}/arrive-proof`, { method: 'sound', code: hc.code }, w.token)).status).toBe(403);
    const ok = await post(`/v1/bookings/${bid}/arrive-proof`, { method: 'sound', code: hc.code }, res.token);
    expect(ok.status).toBe(200);
    expect(ok.body.data).toMatchObject({ method: 'sound', strength: 0.7 });
    expect((await post(`/v1/bookings/${bid}/arrive-proof`, { method: 'sound', code: hc.code }, res.token)).status).toBe(422);
  });

  test('sound: expired code is rejected', async () => {
    const { res, w, bid } = await booking();
    const hc = (await get(`/v1/bookings/${bid}/hear-code`, w.token)).body.data;
    await db.pool.query(`UPDATE hear_code SET expires_at = now() - interval '1 second' WHERE booking_id = $1`, [bid]);
    expect((await post(`/v1/bookings/${bid}/arrive-proof`, { method: 'sound', code: hc.code }, res.token)).status).toBe(422);
  });

  test('code: only resident reads it, worker types it, strength 0.4, guesses are limited', async () => {
    const { res, w, bid } = await booking();
    expect((await get(`/v1/bookings/${bid}/presence-code`, w.token)).status).toBe(403);
    const code = (await get(`/v1/bookings/${bid}/presence-code`, res.token)).body.data.code;
    expect(code).toMatch(/^\d{4}$/);
    const wrong = code === '0000' ? '1111' : '0000';
    for (let i = 0; i < 5; i++) expect((await post(`/v1/bookings/${bid}/arrive-proof`, { method: 'code', code: wrong }, w.token)).status).toBe(422);
    expect((await post(`/v1/bookings/${bid}/arrive-proof`, { method: 'code', code }, w.token)).status).toBe(429);
    resetMisses();
    const ok = await post(`/v1/bookings/${bid}/arrive-proof`, { method: 'code', code }, w.token);
    expect(ok.body.data).toMatchObject({ method: 'code', strength: 0.4 });
  });

  test('outsiders cannot submit proof', async () => {
    const { bid } = await booking();
    const stranger = await reg('pp_x', 'worker', 'plumber');
    expect((await post(`/v1/bookings/${bid}/arrive-proof`, { method: 'radio' }, stranger.token)).status).toBe(403);
  });
});
