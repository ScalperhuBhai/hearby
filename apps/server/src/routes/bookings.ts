/**
 * routes/bookings.ts — Booking lifecycle routes.
 *
 * POST /v1/bookings/:id/events       — advance state (on_the_way, arrived, done, cancel)
 * POST /v1/bookings/:id/rate         — resident submits rating
 * POST /v1/bookings/:id/arrive-proof — submit proof of presence at arrived state
 * GET  /v1/bookings/:id              — get booking details
 * GET  /v1/bookings                  — list my bookings
 * GET  /v1/bookings/:id/messages     — booking chat history
 * POST /v1/bookings/:id/share        — create a read-only share token
 * GET  /v1/bookings/share/:token     — public share view (handle, trust level, state)
 * POST /v1/bookings/:id/sos          — SOS: notify shared contact + return 112 helpline
 *
 * Design: design.md § API routes; requirements.md AC-06–AC-09
 */

import { isAutopiloted } from '../jobs/autopilot.js';
import { Router } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { requireAuth } from '../middleware/auth.js';
import { getPool } from '../db/pool.js';
import {
  calcCommission, calcPayout, canWorkerTransition, canCancel,
  toPaise, MATCH_BUILDING,
} from '@hearby/shared';
import { presenceCodeFor, issueHearCode, consumeHearCode, scoreUsers, codeLocked, noteMiss } from '../radio/radio.js';
import { sendToUser } from '../ws/connections.js';
import { getPubSub } from '../ws/pubsub.js';
import { logger } from '../logger.js';

export const bookingsRouter = Router();

const eventSchema = z.object({
  action: z.enum(['on_the_way', 'arrived', 'done', 'cancel']),
});

/** Map action string to BookingState */
function actionToState(action: string): import('@hearby/shared').BookingState {
  if (action === 'cancel') return 'cancelled';
  return action as import('@hearby/shared').BookingState;
}

bookingsRouter.post('/:id/events', requireAuth, async (req, res) => {
  const user = req.user!;
  const bookingId = req.params['id']!;

  const parsed = eventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ ok: false, error: { code: 'VALIDATION', message: parsed.error.message } });
    return;
  }
  const { action } = parsed.data;

  const pool = await getPool();
  const { rows } = await pool.query(
    'SELECT state, worker_id, resident_id FROM booking WHERE id = $1',
    [bookingId],
  );
  if (!rows.length) {
    res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Booking not found' } });
    return;
  }
  const booking = rows[0]!;
  const currentState = booking['state'] as import('@hearby/shared').BookingState;
  const workerId = booking['worker_id'] as string;
  const residentId = booking['resident_id'] as string;
  const isWorker = user.id === workerId;
  const isResident = user.id === residentId;

  if (!isWorker && !isResident) {
    res.status(403).json({ ok: false, error: { code: 'FORBIDDEN', message: 'Not a party to this booking' } });
    return;
  }

  if (action === 'cancel') {
    if (!canCancel(currentState)) {
      res.status(422).json({ ok: false, error: { code: 'INVALID_TRANSITION', message: `Cannot cancel from state '${currentState}'` } });
      return;
    }
    const cancelledBy = isWorker ? 'worker' : 'resident';
    await pool.query(
      `UPDATE booking SET state = 'cancelled', cancelled_at = now(), cancelled_by = $2 WHERE id = $1`,
      [bookingId, cancelledBy],
    );
    await pool.query(
      `UPDATE job SET state = 'cancelled' WHERE id = (SELECT job_id FROM booking WHERE id = $1)`,
      [bookingId],
    );
    await recordBookingEvent(pool, bookingId, currentState, 'cancelled', cancelledBy);
    await notifyBothParties(residentId, workerId, { type: 'BOOKING_UPDATED', bookingId, state: 'cancelled' });
    res.json({ ok: true, data: { state: 'cancelled' } });
    return;
  }

  // Worker-driven forward transitions
  if (!isWorker) {
    res.status(403).json({ ok: false, error: { code: 'FORBIDDEN', message: 'Only the worker can advance state' } });
    return;
  }

  const nextState = canWorkerTransition(currentState);
  if (!nextState || nextState !== actionToState(action)) {
    res.status(422).json({ ok: false, error: { code: 'INVALID_TRANSITION', message: `Cannot transition from '${currentState}' with action '${action}'` } });
    return;
  }

  // 'arrived' requires a proof of presence (04-RADIOPRINT.md)
  if (action === 'arrived') {
    const { rows: proofRows } = await pool.query(
      'SELECT id FROM presence_proof WHERE booking_id = $1',
      [bookingId],
    );
    if (!proofRows.length) {
      res.status(422).json({ ok: false, error: { code: 'PROOF_REQUIRED', message: 'Submit POST /v1/bookings/:id/arrive-proof before marking arrived' } });
      return;
    }
  }

  // Build SET clause for timestamp field
  const timestampField: Record<string, string> = {
    on_the_way: 'on_the_way_at',
    arrived: 'arrived_at',
    done: 'done_at',
  };
  const tsField = timestampField[action];

  if (tsField) {
    await pool.query(
      `UPDATE booking SET state = $2, ${tsField} = now() WHERE id = $1`,
      [bookingId, nextState],
    );
  } else {
    await pool.query(`UPDATE booking SET state = $2 WHERE id = $1`, [bookingId, nextState]);
  }

  // Update job state too
  await pool.query(
    `UPDATE job SET state = $2 WHERE id = (SELECT job_id FROM booking WHERE id = $1)`,
    [bookingId, nextState],
  );

  await recordBookingEvent(pool, bookingId, currentState, nextState, 'worker');
  await notifyBothParties(residentId, workerId, { type: 'BOOKING_UPDATED', bookingId, state: nextState });

  // If done, increment present-verified count for worker
  if (nextState === 'done') {
    const { rows: proofRows } = await pool.query(
      'SELECT id FROM presence_proof WHERE booking_id = $1',
      [bookingId],
    );
    if (proofRows.length > 0) {
      await pool.query(
        'UPDATE "user" SET verified_jobs = verified_jobs + 1 WHERE id = $1',
        [workerId],
      );
    }
  }

  res.json({ ok: true, data: { state: nextState } });
});

bookingsRouter.post('/:id/rate', requireAuth, async (req, res) => {
  const user = req.user!;
  const bookingId = req.params['id']!;

  const rateSchema = z.object({ rating: z.number().int().min(1).max(5) });
  const parsed = rateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ ok: false, error: { code: 'VALIDATION', message: parsed.error.message } });
    return;
  }
  const { rating } = parsed.data;

  const pool = await getPool();
  const { rows } = await pool.query(
    'SELECT state, worker_id, resident_id, price_paise, is_out_of_range FROM booking WHERE id = $1',
    [bookingId],
  );
  if (!rows.length) {
    res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Booking not found' } });
    return;
  }
  const booking = rows[0]!;
  if (booking['resident_id'] !== user.id) {
    res.status(403).json({ ok: false, error: { code: 'FORBIDDEN', message: 'Only the resident can rate' } });
    return;
  }
  if (booking['state'] !== 'done') {
    res.status(422).json({ ok: false, error: { code: 'INVALID_STATE', message: 'Rating only allowed after done' } });
    return;
  }

  // Require proof of presence before rating (04-RADIOPRINT.md)
  const { rows: proofRows } = await pool.query(
    'SELECT id FROM presence_proof WHERE booking_id = $1',
    [bookingId],
  );
  if (!proofRows.length) {
    res.status(422).json({ ok: false, error: { code: 'PROOF_REQUIRED', message: 'No proof of presence for this booking; rating rejected' } });
    return;
  }

  const pricePaise = toPaise(Number(booking['price_paise']));
  const isOutOfRange = booking['is_out_of_range'] as boolean;
  const commissionPaise = calcCommission(pricePaise, isOutOfRange);
  const workerPayoutPaise = calcPayout(pricePaise, isOutOfRange);
  const workerId = booking['worker_id'] as string;
  const residentId = booking['resident_id'] as string;

  await pool.query(
    `UPDATE booking
     SET state = 'rated', rating = $2, rated_at = now(),
         commission_paise = $3, worker_payout_paise = $4
     WHERE id = $1`,
    [bookingId, rating, commissionPaise, workerPayoutPaise],
  );

  // Update job state
  await pool.query(
    `UPDATE job SET state = 'rated' WHERE id = (SELECT job_id FROM booking WHERE id = $1)`,
    [bookingId],
  );

  // Update worker's rating stats
  await pool.query(
    `UPDATE "user" SET rating_sum = rating_sum + $2, rating_count = rating_count + 1 WHERE id = $1`,
    [workerId, rating],
  );

  await recordBookingEvent(pool, bookingId, 'done', 'rated', 'resident');
  await notifyBothParties(residentId, workerId, { type: 'BOOKING_UPDATED', bookingId, state: 'rated' });

  res.json({
    ok: true,
    data: {
      state: 'rated',
      commissionPaise,
      workerPayoutPaise,
      rating,
    },
  });
});

/** Strength is set by the server: radio > sound > code. The client cannot choose it. */
const PROOF_STRENGTH = { radio: 1.0, sound: 0.7, code: 0.4 } as const;

async function loadPartyBooking(req: import('express').Request, res: import('express').Response) {
  const user = req.user!;
  const pool = await getPool();
  const { rows } = await pool.query(
    'SELECT state, worker_id, resident_id FROM booking WHERE id = $1',
    [req.params['id']!],
  );
  if (!rows.length) {
    res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Booking not found' } });
    return null;
  }
  const b = rows[0]!;
  if (b['worker_id'] !== user.id && b['resident_id'] !== user.id) {
    res.status(403).json({ ok: false, error: { code: 'FORBIDDEN', message: 'Not a party to this booking' } });
    return null;
  }
  return { user, pool, booking: b };
}

/** Resident reads the 4-digit presence code and says it to the worker at the door. */
bookingsRouter.get('/:id/presence-code', requireAuth, async (req, res) => {
  const ctx = await loadPartyBooking(req, res);
  if (!ctx) return;
  if (ctx.booking['resident_id'] !== ctx.user.id) {
    res.status(403).json({ ok: false, error: { code: 'FORBIDDEN', message: 'Only the resident can read the presence code' } });
    return;
  }
  res.json({ ok: true, data: { code: presenceCodeFor(req.params['id']!) } });
});

/** Worker gets a one-time code to play as the sound handshake. */
bookingsRouter.get('/:id/hear-code', requireAuth, async (req, res) => {
  const ctx = await loadPartyBooking(req, res);
  if (!ctx) return;
  if (ctx.booking['worker_id'] !== ctx.user.id) {
    res.status(403).json({ ok: false, error: { code: 'FORBIDDEN', message: 'Only the worker plays the sound handshake' } });
    return;
  }
  if (!['on_the_way', 'arrived'].includes(ctx.booking['state'] as string)) {
    res.status(422).json({ ok: false, error: { code: 'INVALID_STATE', message: 'Hear code is issued while on the way' } });
    return;
  }
  res.json({ ok: true, data: await issueHearCode(req.params['id']!) });
});

bookingsRouter.post('/:id/arrive-proof', requireAuth, async (req, res) => {
  const bookingId = req.params['id']!;
  const proofSchema = z.object({
    method: z.enum(['radio', 'sound', 'code']),
    code: z.string().max(12).optional(),
  }).passthrough();   // client-supplied strength and other extras are ignored
  const parsed = proofSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ ok: false, error: { code: 'VALIDATION', message: parsed.error.message } });
    return;
  }
  const { method, code } = parsed.data;

  const ctx = await loadPartyBooking(req, res);
  if (!ctx) return;
  const { user, pool, booking } = ctx;
  const isWorker = booking['worker_id'] === user.id;

  const allowedStates = ['accepted', 'on_the_way', 'arrived'];
  if (!allowedStates.includes(booking['state'] as string)) {
    res.status(422).json({ ok: false, error: { code: 'INVALID_STATE', message: 'Proof only valid in accepted/on_the_way/arrived states' } });
    return;
  }

  if (method === 'radio') {
    const score = await scoreUsers(booking['worker_id'] as string, booking['resident_id'] as string);
    if (score === null || score < MATCH_BUILDING) {
      res.status(422).json({ ok: false, error: { code: 'NO_RADIO_MATCH', message: 'The two phones do not hear the same radio sky yet' } });
      return;
    }
  } else {
    if (codeLocked(bookingId)) {
      res.status(429).json({ ok: false, error: { code: 'TOO_MANY_TRIES', message: 'Too many wrong codes. Try again in a few minutes.' } });
      return;
    }
    let ok = false;
    if (method === 'sound') {
      if (isWorker) {
        res.status(403).json({ ok: false, error: { code: 'FORBIDDEN', message: 'The resident confirms the sound handshake' } });
        return;
      }
      ok = typeof code === 'string' && /^[0-9a-f]{6}$/.test(code) && await consumeHearCode(bookingId, code);
    } else {
      if (!isWorker) {
        res.status(403).json({ ok: false, error: { code: 'FORBIDDEN', message: 'The worker types the code the resident reads out' } });
        return;
      }
      ok = typeof code === 'string' && code === presenceCodeFor(bookingId);
    }
    if (!ok) {
      noteMiss(bookingId);
      res.status(422).json({ ok: false, error: { code: 'BAD_CODE', message: 'That code does not match' } });
      return;
    }
  }

  const strength = PROOF_STRENGTH[method];
  const proofId = uuidv4();
  await pool.query(
    `INSERT INTO presence_proof (id, booking_id, method, strength) VALUES ($1, $2, $3, $4)`,
    [proofId, bookingId, method, strength],
  );

  res.json({ ok: true, data: { proofId, method, strength } });
});

bookingsRouter.get('/:id', requireAuth, async (req, res) => {
  const user = req.user!;
  const bookingId = req.params['id']!;
  const pool = await getPool();

  const { rows } = await pool.query(
    `SELECT b.id, b.state, b.price_paise, b.commission_paise, b.worker_payout_paise,
            b.is_out_of_range, b.rating, b.accepted_at, b.on_the_way_at, b.arrived_at,
            b.done_at, b.rated_at, b.cancelled_at, b.cancelled_by,
            u_w.handle AS worker_handle, u_w.trade AS worker_trade,
            u_w.rating_sum, u_w.rating_count, u_w.verified_jobs,
            u_r.handle AS resident_handle,
            (SELECT COUNT(*) FROM booking bb WHERE bb.worker_id = b.worker_id AND bb.state IN ('done','rated')) AS worker_jobs,
            j.description, j.trade
     FROM booking b
     JOIN "user" u_w ON u_w.id = b.worker_id
     JOIN "user" u_r ON u_r.id = b.resident_id
     JOIN job j ON j.id = b.job_id
     WHERE b.id = $1 AND (b.worker_id = $2 OR b.resident_id = $2)`,
    [bookingId, user.id],
  );
  if (!rows.length) {
    res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Booking not found' } });
    return;
  }
  const r = rows[0]!;
  const { rows: pr } = await pool.query(
    'SELECT method FROM presence_proof WHERE booking_id = $1 ORDER BY strength DESC, created_at DESC LIMIT 1', [bookingId]);
  res.json({
    ok: true,
    data: {
      id: r['id'],
      state: r['state'],
      proofMethod: (pr[0]?.['method'] as string | undefined) ?? null,
      autopilot: isAutopiloted(r['id'] as string),
      pricePaise: r['price_paise'],
      commissionPaise: r['commission_paise'],
      workerPayoutPaise: r['worker_payout_paise'],
      isOutOfRange: r['is_out_of_range'],
      rating: r['rating'],
      trade: r['trade'],
      description: r['description'],
      workerHandle: r['worker_handle'],
      residentHandle: r['resident_handle'],
      workerJobs: Number(r['worker_jobs'] ?? 0),
      workerVerifiedJobs: Number(r['verified_jobs'] ?? 0),
      workerTrade: r['worker_trade'],
      workerRating: r['rating_count'] ? (r['rating_sum'] as number) / (r['rating_count'] as number) : null,
      workerTrustLevel: trustLevel(r['verified_jobs'] as number, false),
      acceptedAt: r['accepted_at'],
      onTheWayAt: r['on_the_way_at'],
      arrivedAt: r['arrived_at'],
      doneAt: r['done_at'],
      ratedAt: r['rated_at'],
      cancelledAt: r['cancelled_at'],
      cancelledBy: r['cancelled_by'],
      // No phone, no exact coordinates
    },
  });
});

bookingsRouter.get('/', requireAuth, async (req, res) => {
  const user = req.user!;
  const pool = await getPool();
  const { rows } = await pool.query(
    `SELECT b.id, b.state, b.price_paise, b.is_out_of_range, b.accepted_at,
            j.trade, j.description,
            u_w.handle AS worker_handle
     FROM booking b
     JOIN job j ON j.id = b.job_id
     JOIN "user" u_w ON u_w.id = b.worker_id
     WHERE b.worker_id = $1 OR b.resident_id = $1
     ORDER BY b.accepted_at DESC
     LIMIT 50`,
    [user.id],
  );
  res.json({
    ok: true,
    data: rows.map(r => ({
      id: r['id'],
      state: r['state'],
      pricePaise: r['price_paise'],
      isOutOfRange: r['is_out_of_range'],
      acceptedAt: r['accepted_at'],
      trade: r['trade'],
      description: r['description'],
      workerHandle: r['worker_handle'],
    })),
  });
});

bookingsRouter.get('/:id/messages', requireAuth, async (req, res) => {
  const user = req.user!;
  const bookingId = req.params['id']!;
  const pool = await getPool();

  const { rows: party } = await pool.query(
    'SELECT id FROM booking WHERE id = $1 AND (worker_id = $2 OR resident_id = $2)',
    [bookingId, user.id],
  );
  if (!party.length) {
    res.status(403).json({ ok: false, error: { code: 'FORBIDDEN', message: 'Not a party to this booking' } });
    return;
  }

  const { rows } = await pool.query(
    `SELECT id, sender_handle, body, sent_at
     FROM booking_message
     WHERE booking_id = $1
     ORDER BY sent_at ASC
     LIMIT 200`,
    [bookingId],
  );
  res.json({
    ok: true,
    data: rows.map(r => ({
      id: r['id'],
      senderHandle: r['sender_handle'],
      body: r['body'],
      sentAt: r['sent_at'],
    })),
  });
});

bookingsRouter.post('/:id/share', requireAuth, async (req, res) => {
  const user = req.user!;
  const bookingId = req.params['id']!;
  const pool = await getPool();

  const { rows } = await pool.query(
    'SELECT state, worker_id, resident_id, share_token FROM booking WHERE id = $1',
    [bookingId],
  );
  if (!rows.length) {
    res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Booking not found' } });
    return;
  }
  const b = rows[0]!;
  if (b['worker_id'] !== user.id && b['resident_id'] !== user.id) {
    res.status(403).json({ ok: false, error: { code: 'FORBIDDEN', message: 'Not a party to this booking' } });
    return;
  }

  let token = b['share_token'] as string | null;
  if (!token) {
    token = uuidv4();
    await pool.query('UPDATE booking SET share_token = $2 WHERE id = $1', [bookingId, token]);
  }

  res.json({ ok: true, data: { shareToken: token, shareUrl: `/v1/bookings/share/${token}` } });
});

bookingsRouter.get('/share/:token', async (req, res) => {
  const pool = await getPool();
  const { rows } = await pool.query(
    `SELECT b.state, b.accepted_at,
            u_w.handle AS worker_handle, u_w.verified_jobs, u_w.report_frozen,
            j.trade
     FROM booking b
     JOIN "user" u_w ON u_w.id = b.worker_id
     JOIN job j ON j.id = b.job_id
     WHERE b.share_token = $1`,
    [req.params['token']!],
  );
  if (!rows.length) {
    res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Share link not found' } });
    return;
  }
  const r = rows[0]!;
  // Return minimal public data — no phone, no address
  res.json({
    ok: true,
    data: {
      state: r['state'],
      workerHandle: r['worker_handle'],
      workerTrade: r['trade'],
      workerTrustLevel: trustLevel(r['verified_jobs'] as number, r['report_frozen'] as boolean),
      acceptedAt: r['accepted_at'],
    },
  });
});

bookingsRouter.post('/:id/sos', requireAuth, async (req, res) => {
  const user = req.user!;
  const bookingId = req.params['id']!;
  const pool = await getPool();

  const { rows } = await pool.query(
    'SELECT state, worker_id, resident_id, share_token FROM booking WHERE id = $1',
    [bookingId],
  );
  if (!rows.length) {
    res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Booking not found' } });
    return;
  }
  const b = rows[0]!;
  if (b['worker_id'] !== user.id && b['resident_id'] !== user.id) {
    res.status(403).json({ ok: false, error: { code: 'FORBIDDEN', message: 'Not a party to this booking' } });
    return;
  }

  // The other party is the shared contact
  const otherId = user.id === b['worker_id'] ? b['resident_id'] as string : b['worker_id'] as string;

  // Notify the other party via WebSocket
  sendToUser(otherId, {
    type: 'BOOKING_UPDATED',
    bookingId,
    state: b['state'],
    sos: true,
    sosBy: user.handle,
  });

  logger.warn({ bookingId, by: user.id }, 'SOS triggered');

  // 112 is the universal emergency number in India
  res.json({
    ok: true,
    data: {
      message: 'SOS recorded. Emergency services number: 112',
      emergencyNumber: '112',
      bookingId,
    },
  });
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function recordBookingEvent(
  pool: Awaited<ReturnType<typeof getPool>>,
  bookingId: string,
  fromState: string,
  toState: string,
  actor: string,
): Promise<void> {
  await pool.query(
    `INSERT INTO booking_event (id, booking_id, from_state, to_state, actor)
     VALUES ($1, $2, $3, $4, $5)`,
    [uuidv4(), bookingId, fromState, toState, actor],
  );
}

async function notifyBothParties(
  residentId: string,
  workerId: string,
  message: Record<string, unknown>,
): Promise<void> {
  const pubsub = await getPubSub();
  await pubsub.publish(`user:${residentId}`, JSON.stringify(message));
  await pubsub.publish(`user:${workerId}`, JSON.stringify(message));
}

/** Trust level: 0 verified_jobs → 'new', 1-9 → 'building', 10+ → 'trusted'. Frozen = no badge. */
export function trustLevel(verifiedJobs: number, frozen: boolean): string {
  if (frozen) return 'new';
  if (verifiedJobs >= 10) return 'trusted';
  if (verifiedJobs >= 1) return 'building';
  return 'new';
}
