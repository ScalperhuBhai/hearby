// End-to-end smoke test: starts a real server (fresh PGlite dir) and plays the whole booking
// story over HTTP + WebSocket as a resident and a worker. Prints PASS/FAIL per step.
//
//   node scripts/smoke.mjs                 # builds nothing; needs `npm run build` first
//   SMOKE_PORT=47103 node scripts/smoke.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const serverDir = path.join(root, 'apps/server');
const PORT = Number(process.env.SMOKE_PORT ?? 47103);
const BASE = `http://127.0.0.1:${PORT}`;
const dataDir = mkdtempSync(path.join(tmpdir(), 'hearby-smoke-'));

let failures = 0;
const results = [];
async function step(name, fn) {
  try {
    await fn();
    console.log(`PASS  ${name}`);
    results.push([name, true]);
  } catch (e) {
    failures++;
    console.log(`FAIL  ${name}\n      ${e instanceof Error ? e.message : e}`);
    results.push([name, false]);
  }
}
function check(cond, msg) { if (!cond) throw new Error(msg); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(method, p, token, body) {
  const res = await fetch(`${BASE}${p}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch { /* non-JSON */ }
  return { status: res.status, json, data: json?.data };
}

/** WebSocket client that records every message and lets a test wait for one. */
function openWs(token) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/rt?token=${encodeURIComponent(token)}`);
    const msgs = [];
    const waiters = [];
    ws.onmessage = (ev) => {
      const m = JSON.parse(String(ev.data));
      msgs.push(m);
      for (const w of [...waiters]) if (w.pred(m)) { waiters.splice(waiters.indexOf(w), 1); w.resolve(m); }
    };
    ws.onerror = () => reject(new Error('websocket error'));
    ws.onopen = () => resolve({
      ws, msgs,
      send: (o) => ws.send(JSON.stringify(o)),
      waitFor: (pred, ms = 5000) => {
        const hit = msgs.find(pred);
        if (hit) return Promise.resolve(hit);
        return new Promise((res, rej) => {
          const w = { pred, resolve: res };
          waiters.push(w);
          setTimeout(() => { const i = waiters.indexOf(w); if (i >= 0) { waiters.splice(i, 1); rej(new Error('timed out waiting for websocket message')); } }, ms);
        });
      },
      close: () => ws.close(),
    });
  });
}

// ---- start the server ----
const entry = path.join(serverDir, 'dist/index.js');
if (!existsSync(entry)) { console.error('server not built: run `npm run build` first'); process.exit(2); }
const server = spawn(process.execPath, ['--import', './register.js', 'dist/index.js'], {
  cwd: serverDir,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', PGLITE_DIR: path.join(dataDir, 'db'), DATABASE_URL: '', REDIS_URL: '', NODE_ENV: 'development', JWT_SECRET: 'smoke-test-secret-smoke-test-secret-0000', LOG_LEVEL: 'warn', DEMO_KEEPALIVE: '0' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverLog = '';
server.stdout.on('data', (d) => { serverLog += d; });
server.stderr.on('data', (d) => { serverLog += d; });
let exited = false;
server.on('exit', () => { exited = true; });

async function stopServer() {
  if (!exited) {
    server.kill('SIGTERM');
    for (let i = 0; i < 30 && !exited; i++) await sleep(100);
    if (!exited) server.kill('SIGKILL');
  }
  rmSync(dataDir, { recursive: true, force: true });
}

const LAT = 19.076, LNG = 72.8777;
const RES = { handle: 'smoke_res', password: 'smokepass1', role: 'resident' };
const WRK = { handle: 'smoke_wrk', password: 'smokepass1', role: 'worker', trade: 'plumber' };
const ctx = {};

try {
  await step('server starts and /healthz is ok', async () => {
    let ok = false;
    for (let i = 0; i < 100 && !exited; i++) {
      try { const r = await fetch(`${BASE}/healthz`); if (r.ok) { ok = true; break; } } catch { /* not yet */ }
      await sleep(200);
    }
    check(ok, 'server did not become healthy\n' + serverLog.slice(-1500));
  });
  if (failures) throw new Error('server did not start');

  await step('landing page served at /', async () => {
    const r = await fetch(`${BASE}/`);
    const t = await r.text();
    check(r.status === 200 && /hearby/i.test(t), `status ${r.status}`);
  });
  await step('web app served at /app/ (and client routes fall back)', async () => {
    const r = await fetch(`${BASE}/app/`);
    const t = await r.text();
    check(r.status === 200 && t.includes('id="root"'), `status ${r.status}`);
    const r2 = await fetch(`${BASE}/app/tune`);
    check(r2.status === 200, `/app/tune status ${r2.status}`);
    const js = t.match(/src="(\/app\/[^"]+\.js)"/)?.[1];
    check(js, 'no script tag');
    const rj = await fetch(`${BASE}${js}`);
    check(rj.status === 200, `script ${js} status ${rj.status}`);
  });

  await step('register resident + worker, login', async () => {
    const a = await api('POST', '/v1/auth/register', null, RES);
    const b = await api('POST', '/v1/auth/register', null, WRK);
    check(a.status === 201 && b.status === 201, `register ${a.status}/${b.status} ${JSON.stringify(a.json)}`);
    const la = await api('POST', '/v1/auth/login', null, { handle: RES.handle, password: RES.password });
    const lb = await api('POST', '/v1/auth/login', null, { handle: WRK.handle, password: WRK.password });
    check(la.status === 200 && lb.status === 200, 'login failed');
    ctx.rTok = la.data.token; ctx.wTok = lb.data.token;
    const bad = await api('POST', '/v1/auth/login', null, { handle: RES.handle, password: 'wrongwrong' });
    check(bad.status === 401, `bad password gave ${bad.status}`);
  });

  await step('tune in (presence) and see each other on the channel, distance bands only', async () => {
    const p1 = await api('POST', '/v1/presence', ctx.rTok, { lat: LAT, lng: LNG });
    const p2 = await api('POST', '/v1/presence', ctx.wTok, { lat: LAT + 0.00012, lng: LNG + 0.00006 }); // ~15 m
    check(p1.status === 200 && p2.status === 200, `presence ${p1.status}/${p2.status}`);
    const ch = await api('GET', '/v1/channel', ctx.rTok);
    check(ch.status === 200, `channel ${ch.status}`);
    const raw = JSON.stringify(ch.json);
    check(raw.includes(WRK.handle), 'worker not on resident channel: ' + raw.slice(0, 300));
    check(!/"(lat|lng|phone|phone_hash)"/.test(raw), 'channel leaks lat/lng/phone');
  });

  await step('open /rt as resident and worker', async () => {
    ctx.rWs = await openWs(ctx.rTok);
    ctx.wWs = await openWs(ctx.wTok);
  });

  await step('channel chat message delivered to the other party over /rt', async () => {
    const text = 'anyone got a ladder?';
    ctx.rWs.send({ type: 'CHANNEL_MSG', body: text });
    const m = await ctx.wWs.waitFor((x) => x.type === 'CHANNEL_MSG' && x.body === text);
    check(m.senderHandle === RES.handle, 'wrong sender ' + m.senderHandle);
    const hist = await api('GET', '/v1/channel/messages', ctx.wTok);
    check(hist.status === 200 && JSON.stringify(hist.json).includes(text), 'message not in history');
  });

  await step('resident calls the channel; offer arrives at the worker over /rt', async () => {
    const j = await api('POST', '/v1/jobs', ctx.rTok, { trade: 'plumber', description: 'Kitchen tap is leaking' });
    check(j.status === 201, `post job ${j.status} ${JSON.stringify(j.json)}`);
    ctx.jobId = j.data.id;
    const o = await ctx.wWs.waitFor((x) => x.type === 'JOB_OFFERED' && x.jobId === ctx.jobId);
    check(o.offerId, 'offer has no offerId');
    check(!/lat|lng|phone/i.test(Object.keys(o).join(',')), 'offer leaks location/phone fields');
    ctx.offerId = o.offerId;
    const list = await api('GET', '/v1/offers', ctx.wTok);
    check(list.status === 200 && list.data.some((x) => x.id === ctx.offerId), 'offer not in GET /v1/offers');
  });

  await step('worker accepts; resident is notified; second accept is rejected (409)', async () => {
    const a = await api('POST', `/v1/offers/${ctx.offerId}/accept`, ctx.wTok);
    check(a.status === 200, `accept ${a.status} ${JSON.stringify(a.json)}`);
    ctx.bookingId = a.data.bookingId;
    check(a.data.commissionPaise + a.data.workerPayoutPaise === a.data.pricePaise, 'commission + payout != price');
    check(a.data.commissionPaise === Math.round(a.data.pricePaise * 0.1), `in-range commission not 10%: ${a.data.commissionPaise}/${a.data.pricePaise}`);
    await ctx.rWs.waitFor((x) => x.type === 'BOOKING_UPDATED' && x.bookingId === ctx.bookingId && x.state === 'accepted');
    const again = await api('POST', `/v1/offers/${ctx.offerId}/accept`, ctx.wTok);
    check(again.status === 409, `second accept gave ${again.status}`);
  });

  await step('booking chat message delivered both ways over /rt', async () => {
    ctx.wWs.send({ type: 'BOOKING_MSG', bookingId: ctx.bookingId, body: 'On my way in 2 minutes' });
    const m = await ctx.rWs.waitFor((x) => x.type === 'BOOKING_MSG' && x.body === 'On my way in 2 minutes');
    check(m.senderHandle === WRK.handle, 'wrong sender');
    ctx.rWs.send({ type: 'BOOKING_MSG', bookingId: ctx.bookingId, body: 'Thanks, door is open' });
    await ctx.wWs.waitFor((x) => x.type === 'BOOKING_MSG' && x.body === 'Thanks, door is open');
    const hist = await api('GET', `/v1/bookings/${ctx.bookingId}/messages`, ctx.rTok);
    check(hist.status === 200 && JSON.stringify(hist.json).includes('Thanks, door is open'), 'booking history missing message');
  });

  await step('states: arrive requires proof, then on_the_way → arrived → done', async () => {
    const ev = (action) => api('POST', `/v1/bookings/${ctx.bookingId}/events`, ctx.wTok, { action });
    const otw = await ev('on_the_way');
    check(otw.status === 200 && otw.data.state === 'on_the_way', `on_the_way ${otw.status}`);
    await ctx.rWs.waitFor((x) => x.type === 'BOOKING_UPDATED' && x.state === 'on_the_way');
    const noProof = await ev('arrived');
    check(noProof.status === 422, `arrived without proof gave ${noProof.status}`);
    const pcode = await api('GET', `/v1/bookings/${ctx.bookingId}/presence-code`, ctx.rTok);
    check(pcode.status === 200 && /^\d{4}$/.test(pcode.data?.code ?? ''), `presence-code ${pcode.status}`);
    const pr = await api('POST', `/v1/bookings/${ctx.bookingId}/arrive-proof`, ctx.wTok, { method: 'code', code: pcode.data.code });
    check(pr.status === 200, `proof ${pr.status} ${JSON.stringify(pr.json)}`);
    const arr = await ev('arrived');
    check(arr.status === 200 && arr.data.state === 'arrived', `arrived ${arr.status}`);
    const done = await ev('done');
    check(done.status === 200 && done.data.state === 'done', `done ${done.status}`);
    await ctx.rWs.waitFor((x) => x.type === 'BOOKING_UPDATED' && x.state === 'done');
    const skip = await api('POST', `/v1/bookings/${ctx.bookingId}/events`, ctx.rTok, { action: 'done' });
    check(skip.status === 403 || skip.status === 422, `resident advancing state gave ${skip.status}`);
  });

  await step('resident rates; commission is 10% and adds up', async () => {
    const r = await api('POST', `/v1/bookings/${ctx.bookingId}/rate`, ctx.rTok, { rating: 5 });
    check(r.status === 200 && r.data.state === 'rated', `rate ${r.status} ${JSON.stringify(r.json)}`);
    const b = await api('GET', `/v1/bookings/${ctx.bookingId}`, ctx.rTok);
    check(b.status === 200, 'get booking');
    const d = b.data;
    check(d.commissionPaise + d.workerPayoutPaise === d.pricePaise, 'commission + payout != price');
    check(d.commissionPaise === Math.round(d.pricePaise * 0.1), 'not 10%');
    check(!/phone|"lat"|"lng"/.test(JSON.stringify(b.json)), 'booking detail leaks phone/coords');
  });

  await step('worker earnings show payout and commission', async () => {
    const e = await api('GET', '/v1/earnings', ctx.wTok);
    check(e.status === 200, `earnings ${e.status}`);
    const raw = JSON.stringify(e.json);
    const b = (await api('GET', `/v1/bookings/${ctx.bookingId}`, ctx.wTok)).data;
    check(raw.includes(String(b.workerPayoutPaise)) && raw.includes(String(b.commissionPaise)), 'earnings do not include the booking amounts: ' + raw.slice(0, 300));
  });

  await step('demand map endpoint answers (privacy floor applies)', async () => {
    const d = await api('GET', `/v1/demand?lat=${LAT}&lng=${LNG}`, ctx.rTok);
    check(d.status === 200 && Array.isArray(d.data), `demand ${d.status}`);
    check(d.data.length === 0, 'cell with 1 job must not be shown (floor is 3)');
  });

  await step('out-of-range booking of a past worker is priced at 15% commission', async () => {
    // The resident walks far away from every worker, then re-books the worker who helped before.
    const far = await api('POST', '/v1/presence', ctx.rTok, { lat: LAT + 0.02, lng: LNG + 0.02 });
    check(far.status === 200, 'presence far');
    const wid = (await api('POST', '/v1/auth/login', null, { handle: WRK.handle, password: WRK.password })).data.user.id;
    const j = await api('POST', '/v1/jobs/' + ctx.jobId + '/out-of-range', ctx.rTok, { trade: 'plumber', description: 'Pipe under the sink again', workerId: wid });
    check(j.status === 201, `out-of-range ${j.status} ${JSON.stringify(j.json)}`);
    check(j.data.isOutOfRange === true, 'not flagged out of range');
    const o = await ctx.wWs.waitFor((x) => x.type === 'JOB_OFFERED' && x.jobId === j.data.id);
    const a = await api('POST', `/v1/offers/${o.offerId}/accept`, ctx.wTok);
    check(a.status === 200, `accept ${a.status} ${JSON.stringify(a.json)}`);
    check(a.data.commissionPaise === Math.round(a.data.pricePaise * 0.15), `commission not 15%: ${a.data.commissionPaise}/${a.data.pricePaise}`);
    check(a.data.commissionPaise + a.data.workerPayoutPaise === a.data.pricePaise, 'commission + payout != price');
  });

  await step('unauthenticated and foreign access is refused', async () => {
    const a = await api('GET', '/v1/channel');
    check(a.status === 401, `no token gave ${a.status}`);
    const outsider = await api('POST', '/v1/auth/register', null, { handle: 'smoke_out', password: 'smokepass1', role: 'resident' });
    const b = await api('GET', `/v1/bookings/${ctx.bookingId}`, outsider.data.token);
    check(b.status === 404 || b.status === 403, `outsider read booking: ${b.status}`);
  });
} catch (e) {
  console.log(`FAIL  aborted: ${e instanceof Error ? e.message : e}`);
  failures++;
} finally {
  ctx.rWs?.close(); ctx.wWs?.close();
  await stopServer();
}

const passed = results.filter(([, ok]) => ok).length;
console.log(`\n${passed}/${results.length} steps passed${failures ? `, ${failures} failure(s)` : ''}`);
process.exit(failures ? 1 : 0);
