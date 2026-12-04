/**
 * jobs/autopilot.ts — demo-worker autopilot (spec UI-31).
 *
 * In a private demo street only: when a visitor calls the channel and nobody plays the worker tab within
 * AUTOPILOT_WAIT seconds, another demo worker of that trade answers through the same public API a phone would use:
 * accept → on my way → arrival proven with the resident's code → done. The visitor then rates the job.
 * Real (non-demo) accounts are never touched. DEMO_AUTOPILOT=0 turns it off; AUTOPILOT_SCALE speeds it up in tests.
 * The booking response carries autopilot: true so the app labels the worker as a demo worker.
 */
import { v4 as uuidv4 } from 'uuid';
import { distanceM } from '@hearby/shared';
import { getPool } from '../db/pool.js';
import { signToken } from '../middleware/auth.js';
import { presenceCodeFor } from '../radio/radio.js';
import { DEMO_WORKER_HANDLE } from '../seed/seed.js';
import { logger } from '../logger.js';

const piloted = new Set<string>();
export const isAutopiloted = (bookingId: string): boolean => piloted.has(bookingId);

const scale = () => Number(process.env['AUTOPILOT_SCALE'] ?? 1);
const sleep = (s: number) => new Promise((r) => setTimeout(r, s * 1000 * scale()));
const base = () => `http://127.0.0.1:${process.env['PORT'] ?? 47100}`;

async function call(token: string, path: string, body?: unknown): Promise<Record<string, unknown>> {
  const init: RequestInit = { method: body === undefined ? 'GET' : 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' } };
  if (body !== undefined) init.body = JSON.stringify(body);
  const r = await fetch(base() + path, init);
  const j = (await r.json().catch(() => ({}))) as { ok?: boolean; data?: Record<string, unknown>; error?: { code?: string } };
  if (!r.ok || !j.ok) throw new Error(`${path} → ${r.status} ${j.error?.code ?? ''}`);
  return j.data ?? {};
}

/** Called after a job is posted. Does nothing outside demo streets. */
export function maybeAutopilot(jobId: string, residentId: string): void {
  if (process.env['DEMO_AUTOPILOT'] === '0') return;
  void run(jobId, residentId).catch((err) => logger.warn({ err: (err as Error).message, jobId }, 'Autopilot stopped'));
}

async function run(jobId: string, residentId: string): Promise<void> {
  const pool = await getPool();
  const { rows: rs } = await pool.query('SELECT sandbox FROM "user" WHERE id = $1', [residentId]);
  const sandbox = rs[0]?.['sandbox'] as string | null | undefined;
  if (!sandbox) return;                                       // real accounts: never

  await sleep(Number(process.env['AUTOPILOT_WAIT'] ?? 14));   // give the visitor time to play the worker tab
  const { rows: js } = await pool.query('SELECT state, trade, lat, lng FROM job WHERE id = $1', [jobId]);
  const job = js[0];
  if (!job || !['posted', 'offered'].includes(job['state'] as string)) return;   // someone accepted or it was cancelled

  // Another demo worker of this trade (the visitor's own demo worker stays free for the worker tab), nearest first.
  const { rows: ws } = await pool.query(
    `SELECT u.id, u.handle, u.role, u.trade, p.lat, p.lng FROM "user" u JOIN presence p ON p.user_id = u.id
      WHERE u.sandbox = $1 AND u.trade = $2 AND u.role IN ('worker','both') AND u.report_frozen = FALSE
      ORDER BY (u.handle = $3), u.handle`,
    [sandbox, job['trade'], DEMO_WORKER_HANDLE]);
  if (!ws.length) return;
  const w = [...ws].sort((a, b) => Number(a['handle'] === DEMO_WORKER_HANDLE) - Number(b['handle'] === DEMO_WORKER_HANDLE)
    || distanceM({ lat: Number(job['lat']), lng: Number(job['lng']) }, { lat: Number(a['lat']), lng: Number(a['lng']) }) - distanceM({ lat: Number(job['lat']), lng: Number(job['lng']) }, { lat: Number(b['lat']), lng: Number(b['lng']) }))[0]!;
  const token = signToken({ id: w['id'] as string, handle: w['handle'] as string, role: w['role'] as 'worker', trade: (w['trade'] as string) ?? null });

  // Make sure this worker holds an offer (it may sit outside the first 50 m wave).
  let { rows: os } = await pool.query('SELECT id FROM offer WHERE job_id = $1 AND worker_id = $2', [jobId, w['id']]);
  if (!os.length) {
    const dist = distanceM({ lat: Number(job['lat']), lng: Number(job['lng']) }, { lat: Number(w['lat']), lng: Number(w['lng']) });
    await pool.query(`INSERT INTO offer (id, job_id, worker_id, distance_m, wave) VALUES ($1,$2,$3,$4,2) ON CONFLICT (job_id, worker_id) DO NOTHING`,
      [uuidv4(), jobId, w['id'], dist]);
    ({ rows: os } = await pool.query('SELECT id FROM offer WHERE job_id = $1 AND worker_id = $2', [jobId, w['id']]));
  }
  const acc = await call(token, `/v1/offers/${os[0]!['id'] as string}/accept`, {});
  const bookingId = acc['bookingId'] as string;
  piloted.add(bookingId);
  logger.info({ jobId, bookingId, worker: w['handle'] }, 'Autopilot accepted');

  const still = async (s: string) => {
    const { rows } = await pool.query('SELECT state FROM booking WHERE id = $1', [bookingId]);
    return rows[0]?.['state'] === s;
  };
  await sleep(6);
  if (!(await still('accepted'))) return;
  await call(token, `/v1/bookings/${bookingId}/events`, { action: 'on_the_way' });
  await sleep(18);
  if (!(await still('on_the_way'))) return;
  await call(token, `/v1/bookings/${bookingId}/arrive-proof`, { method: 'code', code: presenceCodeFor(bookingId) });
  await call(token, `/v1/bookings/${bookingId}/events`, { action: 'arrived' });
  await sleep(14);
  if (!(await still('arrived'))) return;
  await call(token, `/v1/bookings/${bookingId}/events`, { action: 'done' });
  logger.info({ bookingId }, 'Autopilot done; waiting for the visitor to rate');
}
