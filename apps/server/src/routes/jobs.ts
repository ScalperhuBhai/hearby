/**
 * routes/jobs.ts — Job posting and offer routes.
 *
 * jobsRouter:   POST /v1/jobs, POST /v1/jobs/:id/out-of-range
 * offersRouter: GET  /v1/offers, POST /v1/offers/:id/accept
 *
 * Design: design.md § API routes; tech.md § Commission rules; requirements.md AC-03–AC-05
 */

import { Router } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { requireAuth } from '../middleware/auth.js';
import { getPool } from '../db/pool.js';
import {
  encode, neighbours, distanceM, toDistanceBand, PRICE_BANDS,
  calcCommission, calcPayout, toPaise, offerWave, OFFER_EXPIRY_MS,
} from '@hearby/shared';
import { sendToUser, getConnection } from '../ws/connections.js';
import { getPubSub } from '../ws/pubsub.js';
import { maybeAutopilot } from '../jobs/autopilot.js';
import { logger } from '../logger.js';

export const jobsRouter = Router();
export const offersRouter = Router();

const jobSchema = z.object({
  trade: z.enum(['plumber', 'electrician', 'carpenter']),
  description: z.string().min(1).max(120),
  schedule: z.string().optional(),
  is_out_of_range: z.boolean().optional().default(false),
});

// ---------------------------------------------------------------------------
// POST /v1/jobs — post a job
// ---------------------------------------------------------------------------

jobsRouter.post('/', requireAuth, async (req, res) => {
  const user = req.user!;
  if (user.role !== 'resident' && user.role !== 'both') {
    res.status(403).json({ ok: false, error: { code: 'FORBIDDEN', message: 'Only residents can post jobs' } });
    return;
  }

  const parsed = jobSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ ok: false, error: { code: 'VALIDATION', message: parsed.error.message } });
    return;
  }
  const { trade, description, is_out_of_range } = parsed.data;
  const schedule = parsed.data.schedule ? new Date(parsed.data.schedule) : new Date();

  const pool = await getPool();
  const { rows: presRows } = await pool.query(
    'SELECT lat, lng, geohash7 FROM presence WHERE user_id = $1',
    [user.id],
  );
  if (!presRows.length) {
    res.status(428).json({ ok: false, error: { code: 'NO_PRESENCE', message: 'Call POST /v1/presence first' } });
    return;
  }
  const pres = presRows[0]!;
  const lat = pres['lat'] as number;
  const lng = pres['lng'] as number;
  const geohash7 = pres['geohash7'] as string;

  const band = PRICE_BANDS[trade];
  const jobId = uuidv4();
  const expiresAt = new Date(Date.now() + OFFER_EXPIRY_MS);

  await pool.query(
    `INSERT INTO job (id, resident_id, trade, description, schedule, geohash7, lat, lng,
                      price_min_paise, price_max_paise, is_out_of_range, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
    [jobId, user.id, trade, description, schedule.toISOString(), geohash7, lat, lng,
     band.minPaise, band.maxPaise, is_out_of_range, expiresAt.toISOString()],
  );

  // Fan-out offers to nearby workers (wave 1)
  await dispatchOffers(pool, jobId, geohash7, lat, lng, trade, 1);
  maybeAutopilot(jobId, user.id);   // demo streets only (spec UI-31)

  res.status(201).json({
    ok: true,
    data: {
      id: jobId,
      trade,
      description,
      priceBand: { minPaise: band.minPaise, maxPaise: band.maxPaise },
      state: 'posted',
      expiresAt: expiresAt.toISOString(),
    },
  });
});

// ---------------------------------------------------------------------------
// POST /v1/jobs/:id/out-of-range
// ---------------------------------------------------------------------------

jobsRouter.post('/:id/out-of-range', requireAuth, async (req, res) => {
  const user = req.user!;
  if (user.role !== 'resident' && user.role !== 'both') {
    res.status(403).json({ ok: false, error: { code: 'FORBIDDEN', message: 'Residents only' } });
    return;
  }
  const schema = z.object({
    trade: z.enum(['plumber', 'electrician', 'carpenter']),
    description: z.string().min(1).max(120),
    workerId: z.string().uuid().optional(), // a past worker to book directly
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ ok: false, error: { code: 'VALIDATION', message: parsed.error.message } });
    return;
  }

  const pool = await getPool();
  const { rows: presRows } = await pool.query(
    'SELECT lat, lng, geohash7 FROM presence WHERE user_id = $1',
    [user.id],
  );
  if (!presRows.length) {
    res.status(428).json({ ok: false, error: { code: 'NO_PRESENCE', message: 'Call POST /v1/presence first' } });
    return;
  }
  const pres = presRows[0]!;
  const lat = pres['lat'] as number;
  const lng = pres['lng'] as number;
  const geohash7 = pres['geohash7'] as string;
  const { trade, description } = parsed.data;
  const band = PRICE_BANDS[trade];
  const jobId = uuidv4();
  const expiresAt = new Date(Date.now() + OFFER_EXPIRY_MS);

  await pool.query(
    `INSERT INTO job (id, resident_id, trade, description, schedule, geohash7, lat, lng,
                      price_min_paise, price_max_paise, is_out_of_range, expires_at)
     VALUES ($1, $2, $3, $4, now(), $5, $6, $7, $8, $9, TRUE, $10)`,
    [jobId, user.id, trade, description, geohash7, lat, lng,
     band.minPaise, band.maxPaise, expiresAt.toISOString()],
  );

  if (parsed.data.workerId) {
    // Direct booking of a past worker (finished job with this resident, same trade)
    const { rows: past } = await pool.query(
      `SELECT 1 FROM booking b JOIN "user" w ON w.id = b.worker_id
       WHERE b.resident_id = $1 AND b.worker_id = $2 AND b.state IN ('done','rated')
         AND w.trade = $3 AND w.report_frozen = FALSE LIMIT 1`,
      [user.id, parsed.data.workerId, trade],
    );
    if (!past.length) {
      await pool.query('DELETE FROM job WHERE id = $1', [jobId]);
      res.status(404).json({ ok: false, error: { code: 'NOT_PAST_WORKER', message: 'No finished job with that worker' } });
      return;
    }
    const offerId = uuidv4();
    await pool.query(
      `INSERT INTO offer (id, job_id, worker_id, distance_m, wave) VALUES ($1, $2, $3, 9999, 2)`,
      [offerId, jobId, parsed.data.workerId],
    );
    await pool.query(`UPDATE job SET state = 'offered' WHERE id = $1`, [jobId]);
    await (await getPubSub()).publish(`user:${parsed.data.workerId}`, JSON.stringify({
      type: 'JOB_OFFERED', offerId, jobId, trade, description,
      distanceBand: toDistanceBand(9999),
      priceMinPaise: band.minPaise, priceMaxPaise: band.maxPaise, expiresAt: expiresAt.toISOString(),
    }));
  } else {
    await dispatchOffers(pool, jobId, geohash7, lat, lng, trade, 1);
  }

  res.status(201).json({
    ok: true,
    data: {
      id: jobId,
      trade,
      description,
      isOutOfRange: true,
      priceBand: { minPaise: band.minPaise, maxPaise: band.maxPaise },
      state: 'posted',
      expiresAt: expiresAt.toISOString(),
    },
  });
});

// ---------------------------------------------------------------------------
// GET /v1/offers — worker: list incoming offers
// ---------------------------------------------------------------------------

offersRouter.get('/', requireAuth, async (req, res) => {
  const user = req.user!;
  if (user.role !== 'worker' && user.role !== 'both') {
    res.status(403).json({ ok: false, error: { code: 'FORBIDDEN', message: 'Workers only' } });
    return;
  }

  const pool = await getPool();
  const { rows } = await pool.query(
    `SELECT o.id, o.job_id, o.distance_m, o.sent_at,
            j.trade, j.description, j.price_min_paise, j.price_max_paise,
            j.expires_at, j.state
     FROM offer o
     JOIN job j ON j.id = o.job_id
     WHERE o.worker_id = $1
       AND o.accepted_at IS NULL
       AND j.state IN ('offered', 'posted')
       AND j.expires_at > now()
     ORDER BY o.sent_at DESC`,
    [user.id],
  );

  res.json({
    ok: true,
    data: rows.map(r => ({
      id: r['id'],
      jobId: r['job_id'],
      trade: r['trade'],
      description: r['description'],
      distanceBand: toDistanceBand(r['distance_m'] as number),
      priceMinPaise: r['price_min_paise'],
      priceMaxPaise: r['price_max_paise'],
      expiresAt: r['expires_at'],
    })),
  });
});

// ---------------------------------------------------------------------------
// POST /v1/offers/:id/accept — first accept wins
// ---------------------------------------------------------------------------

offersRouter.post('/:id/accept', requireAuth, async (req, res) => {
  const user = req.user!;
  if (user.role !== 'worker' && user.role !== 'both') {
    res.status(403).json({ ok: false, error: { code: 'FORBIDDEN', message: 'Workers only' } });
    return;
  }

  const offerId = req.params['id']!;
  const pool = await getPool();

  // Serialised transaction — first accept wins (SELECT…FOR UPDATE)
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: offerRows } = await client.query(
      'SELECT job_id FROM offer WHERE id = $1 AND worker_id = $2 FOR UPDATE',
      [offerId, user.id],
    );
    if (!offerRows.length) {
      await client.query('ROLLBACK');
      res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Offer not found' } });
      return;
    }
    const jobId = offerRows[0]!['job_id'] as string;

    const { rows: jobRows } = await client.query(
      `SELECT id, state, trade, price_min_paise, price_max_paise,
              is_out_of_range, resident_id, geohash7
       FROM job WHERE id = $1 FOR UPDATE`,
      [jobId],
    );
    if (!jobRows.length) {
      await client.query('ROLLBACK');
      res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Job not found' } });
      return;
    }
    const job = jobRows[0]!;
    if (job['state'] !== 'offered' && job['state'] !== 'posted') {
      await client.query('ROLLBACK');
      res.status(409).json({ ok: false, error: { code: 'CONFLICT', message: 'Job already accepted' } });
      return;
    }

    const { rows: wPresRows } = await client.query(
      'SELECT lat, lng FROM presence WHERE user_id = $1',
      [user.id],
    );
    const workerLat = wPresRows.length ? wPresRows[0]!['lat'] as number : null;
    const workerLng = wPresRows.length ? wPresRows[0]!['lng'] as number : null;

    const pricePaise = toPaise(Math.floor((Number(job['price_min_paise']) + Number(job['price_max_paise'])) / 2));
    const isOutOfRange = job['is_out_of_range'] as boolean;
    const commissionPaise = calcCommission(pricePaise, isOutOfRange);
    const workerPayoutPaise = calcPayout(pricePaise, isOutOfRange);

    const bookingId = uuidv4();
    await client.query(
      `INSERT INTO booking (id, job_id, worker_id, resident_id, price_paise,
                            commission_paise, worker_payout_paise, is_out_of_range,
                            worker_lat_at_accept, worker_lng_at_accept)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [bookingId, jobId, user.id, job['resident_id'], pricePaise,
       commissionPaise, workerPayoutPaise, isOutOfRange, workerLat, workerLng],
    );

    await client.query(`UPDATE job SET state = 'accepted' WHERE id = $1`, [jobId]);
    await client.query(`UPDATE offer SET accepted_at = now() WHERE id = $1`, [offerId]);

    await client.query('COMMIT');

    // Notify parties
    const residentId = job['resident_id'] as string;
    const { rows: resPresRows } = await pool.query(
      'SELECT lat, lng FROM presence WHERE user_id = $1',
      [residentId],
    );
    const residentLat = resPresRows.length ? resPresRows[0]!['lat'] as number : null;
    const residentLng = resPresRows.length ? resPresRows[0]!['lng'] as number : null;

    const pubsub = await getPubSub();
    await pubsub.publish(`user:${residentId}`, JSON.stringify({
      type: 'BOOKING_UPDATED', bookingId, state: 'accepted',
    }));
    sendToUser(user.id, {
      type: 'BOOKING_UPDATED',
      bookingId,
      state: 'accepted',
      residentAddress: residentLat != null
        ? `${residentLat.toFixed(5)},${residentLng!.toFixed(5)}`
        : undefined,
    });

    res.json({
      ok: true,
      data: { bookingId, pricePaise, commissionPaise, workerPayoutPaise, state: 'accepted' },
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    logger.error({ err }, 'Error accepting offer');
    res.status(500).json({ ok: false, error: { code: 'INTERNAL', message: 'Internal server error' } });
  } finally {
    client.release();
  }
});

// ---------------------------------------------------------------------------
// Shared helper: dispatch offers to workers
// ---------------------------------------------------------------------------

export async function dispatchOffers(
  pool: Awaited<ReturnType<typeof getPool>>,
  jobId: string,
  geohash7: string,
  lat: number,
  lng: number,
  trade: string,
  wave: 1 | 2,
): Promise<void> {
  const cells = [geohash7, ...neighbours(geohash7)];
  const placeholders = cells.map((_, i) => `$${i + 3}`).join(',');
  const maxRadius = wave === 1 ? 50 : 150;

  const { rows: workerRows } = await pool.query(
    `SELECT p.user_id, p.lat, p.lng
     FROM presence p
     JOIN "user" u ON u.id = p.user_id
     WHERE u.role IN ('worker','both')
       AND u.trade = $1
       AND u.report_frozen = FALSE
       AND (u.verified_jobs >= 10 OR NOT EXISTS (
         SELECT 1 FROM job jb JOIN "user" r ON r.id = jb.resident_id
         WHERE jb.id = $2 AND r.only_trusted = TRUE))
       AND p.geohash7 = ANY(ARRAY[${placeholders}]::text[])
       AND p.last_seen > now() - INTERVAL '5 minutes'
       AND NOT EXISTS (
         SELECT 1 FROM offer o WHERE o.job_id = $2 AND o.worker_id = p.user_id
       )`,
    [trade, jobId, ...cells],
  );

  const pubsub = await getPubSub();

  // Fetch job once for the offer message
  const { rows: jobRows } = await pool.query(
    'SELECT trade, description, price_min_paise, price_max_paise, expires_at FROM job WHERE id = $1',
    [jobId],
  );
  if (!jobRows.length) return;
  const job = jobRows[0]!;

  for (const row of workerRows) {
    const wLat = row['lat'] as number;
    const wLng = row['lng'] as number;
    const dist = distanceM({ lat, lng }, { lat: wLat, lng: wLng });
    const waveNum = offerWave(dist);
    if (!waveNum || waveNum > wave) continue;
    if (dist > maxRadius) continue;

    const offerId = uuidv4();
    await pool.query(
      `INSERT INTO offer (id, job_id, worker_id, distance_m, wave) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (job_id, worker_id) DO NOTHING`,
      [offerId, jobId, row['user_id'], dist, wave],
    );

    const offerMsg = {
      type: 'JOB_OFFERED',
      offerId,
      jobId,
      trade: job['trade'],
      description: job['description'],
      distanceBand: toDistanceBand(dist),
      priceMinPaise: job['price_min_paise'],
      priceMaxPaise: job['price_max_paise'],
      expiresAt: job['expires_at'],
    };

    const conn = getConnection(row['user_id'] as string);
    if (conn) {
      sendToUser(row['user_id'] as string, offerMsg);
    } else {
      await pubsub.publish(`user:${row['user_id'] as string}`, JSON.stringify(offerMsg));
    }
    logger.debug({ jobId, workerId: row['user_id'], dist }, 'Offer sent');
  }

  // Update job state to 'offered'
  await pool.query(
    `UPDATE job SET state = 'offered', offer_wave = $2 WHERE id = $1 AND state IN ('posted','offered')`,
    [jobId, wave],
  );
}
