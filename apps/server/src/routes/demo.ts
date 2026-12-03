/**
 * routes/demo.ts — Demo neighbourhood management.
 *
 * POST /v1/demo/sandbox — a private demo neighbourhood for one visitor (also in production; DEMO_SANDBOX=0 turns it off)
 * POST /v1/demo/reset   — resets the shared seed (non-production only)
 *
 * Design: product.md § Demo neighbourhood affordance
 */

import { Router } from 'express';
import { randomBytes, randomInt } from 'node:crypto';
import rateLimit from 'express-rate-limit';
import { getPool, type DbPool } from '../db/pool.js';
import { logger } from '../logger.js';
import { signToken } from '../middleware/auth.js';
import { runSeed, DEMO_RESIDENT_HANDLE, DEMO_WORKER_HANDLE } from '../seed/seed.js';

export const demoRouter = Router();

/** Hours a private demo neighbourhood lives before the expiry job deletes it. */
export const SANDBOX_TTL_HOURS = Number(process.env['SANDBOX_TTL_HOURS'] ?? 24);

// Each sandbox gets its own block: a random point in a ~25 km × 15 km area, so two visitors never share a channel.
const AREA = { lat0: 18.95, lat1: 19.20, lng0: 72.83, lng1: 72.97 };

const sandboxLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: Number(process.env['SANDBOX_PER_HOUR'] ?? 30),
  message: { ok: false, error: { code: 'RATE_LIMITED', message: 'Too many demo neighbourhoods from this address. Try again in an hour.' } },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * POST /v1/demo/sandbox — seed a fresh neighbourhood (12 residents, 6 workers, their history) that only this
 * visitor sees, and return sessions for its demo resident and demo worker. Nothing is shared between visitors.
 */
demoRouter.post('/sandbox', sandboxLimiter, async (_req, res) => {
  if (process.env['DEMO_SANDBOX'] === '0') {
    res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Not found' } });
    return;
  }
  const pool = await getPool();
  const sandbox = randomBytes(6).toString('hex');
  const centreLat = AREA.lat0 + (randomInt(1_000_000) / 1_000_000) * (AREA.lat1 - AREA.lat0);
  const centreLng = AREA.lng0 + (randomInt(1_000_000) / 1_000_000) * (AREA.lng1 - AREA.lng0);
  try {
    const ids = await runSeed(pool, { sandbox, centreLat, centreLng });
    const { rows } = await pool.query(
      `SELECT u.id, u.handle, u.role, u.trade, p.lat, p.lng FROM "user" u JOIN presence p ON p.user_id = u.id
        WHERE u.id = ANY($1::uuid[])`,
      [[ids[DEMO_RESIDENT_HANDLE], ids[DEMO_WORKER_HANDLE]]],
    );
    const pick = (handle: string) => {
      const r = rows.find((x) => x['handle'] === handle)!;
      const user = { id: r['id'] as string, handle, role: r['role'] as 'resident' | 'worker', trade: (r['trade'] as string | null) ?? null };
      return { token: signToken(user), user, lat: Number(r['lat']), lng: Number(r['lng']) };
    };
    logger.info({ sandbox }, 'Demo sandbox created');
    res.json({ ok: true, data: { sandbox, expiresInHours: SANDBOX_TTL_HOURS, resident: pick(DEMO_RESIDENT_HANDLE), worker: pick(DEMO_WORKER_HANDLE) } });
  } catch (err) {
    logger.error({ err, sandbox }, 'Demo sandbox failed');
    await purgeSandboxes(pool, [sandbox]).catch(() => {});
    res.status(500).json({ ok: false, error: { code: 'INTERNAL', message: 'Could not create a demo neighbourhood' } });
  }
});

/** Delete sandboxes by id, or every sandbox older than SANDBOX_TTL_HOURS when ids is omitted. Returns how many. */
export async function purgeSandboxes(pool: DbPool, ids?: string[]): Promise<number> {
  const { rows } = ids
    ? { rows: ids.map((sandbox) => ({ sandbox })) }
    : await pool.query(
      `SELECT sandbox FROM "user" WHERE sandbox IS NOT NULL
        GROUP BY sandbox HAVING MIN(created_at) < now() - make_interval(hours => $1::int)`,
      [Math.max(1, Math.floor(SANDBOX_TTL_HOURS))],
    );
  const list = rows.map((r) => r['sandbox'] as string);
  if (!list.length) return 0;
  const U = `(SELECT id FROM "user" WHERE sandbox = ANY($1::text[]))`;
  await pool.query(`DELETE FROM report WHERE reporter_id IN ${U} OR reported_id IN ${U}`, [list]);
  await pool.query(`DELETE FROM channel_message WHERE sender_id IN ${U}`, [list]);
  await pool.query(`DELETE FROM booking_message WHERE sender_id IN ${U}`, [list]);
  await pool.query(`DELETE FROM booking WHERE worker_id IN ${U} OR resident_id IN ${U}`, [list]);
  await pool.query(`DELETE FROM offer WHERE worker_id IN ${U}`, [list]);
  // Demand cells this sandbox created, unless a real (non-demo) job also counts there
  await pool.query(
    `DELETE FROM demand_cell d
      WHERE d.geohash7 IN (SELECT geohash7 FROM job WHERE resident_id IN ${U})
        AND NOT EXISTS (SELECT 1 FROM job j JOIN "user" u ON u.id = j.resident_id
                         WHERE j.geohash7 = d.geohash7 AND u.sandbox IS NULL)`,
    [list],
  );
  await pool.query(`DELETE FROM job WHERE resident_id IN ${U}`, [list]);
  await pool.query(`DELETE FROM "user" WHERE sandbox = ANY($1::text[])`, [list]);
  return list.length;
}

demoRouter.post('/reset', async (req, res) => {
  if (process.env['NODE_ENV'] === 'production') {
    res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Not found' } });
    return;
  }

  const pool = await getPool();

  try {
    // Clear all demo data in dependency order
    await pool.query(`DELETE FROM report`);
    await pool.query(`DELETE FROM booking_message`);
    await pool.query(`DELETE FROM channel_message`);
    await pool.query(`DELETE FROM booking_event`);
    await pool.query(`DELETE FROM presence_proof`);
    await pool.query(`DELETE FROM booking`);
    await pool.query(`DELETE FROM offer`);
    await pool.query(`DELETE FROM job`);
    await pool.query(`DELETE FROM demand_cell`);
    await pool.query(`DELETE FROM presence`);
    await pool.query(`DELETE FROM "user"`);

    logger.info('Demo data cleared');

    // Re-run seed
    const { runSeed } = await import('../seed/seed.js');
    await runSeed(pool);

    logger.info('Demo data reseeded');
    res.json({ ok: true, data: { message: 'Demo neighbourhood reset successfully' } });
  } catch (err) {
    logger.error({ err }, 'Demo reset failed');
    res.status(500).json({ ok: false, error: { code: 'INTERNAL', message: 'Reset failed' } });
  }
});
