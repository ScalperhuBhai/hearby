/**
 * routes/reports.ts — User reports.
 *
 * POST /v1/reports — report a user (freezes their trusted badge pending review)
 *
 * Design: 04-RADIOPRINT.md § Proof-of-presence trust + safety
 * Safety rule: NEVER rate by home area or neighbourhood.
 */

import { Router } from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { requireAuth } from '../middleware/auth.js';
import { getPool } from '../db/pool.js';

export const reportsRouter = Router();

const reportSchema = z.object({
  reportedHandle: z.string().min(1),
  bookingId: z.string().uuid().optional(),
  reason: z.string().min(1).max(500),
});

reportsRouter.post('/', requireAuth, async (req, res) => {
  const user = req.user!;
  const parsed = reportSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ ok: false, error: { code: 'VALIDATION', message: parsed.error.message } });
    return;
  }
  const { reportedHandle, bookingId, reason } = parsed.data;

  const pool = await getPool();
  const { rows } = await pool.query(
    // Same neighbourhood only: a demo visitor reports someone in their own sandbox, a real user a real account.
    `SELECT id FROM "user" WHERE handle = $1
       AND sandbox IS NOT DISTINCT FROM (SELECT sandbox FROM "user" WHERE id = $2)`,
    [reportedHandle, user.id],
  );
  if (!rows.length) {
    res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'User not found' } });
    return;
  }
  const reportedId = rows[0]!['id'] as string;

  if (reportedId === user.id) {
    res.status(422).json({ ok: false, error: { code: 'INVALID', message: 'Cannot report yourself' } });
    return;
  }

  const reportId = uuidv4();
  await pool.query(
    `INSERT INTO report (id, reporter_id, reported_id, booking_id, reason)
     VALUES ($1, $2, $3, $4, $5)`,
    [reportId, user.id, reportedId, bookingId ?? null, reason],
  );

  // Freeze reported user's trusted badge
  await pool.query(
    'UPDATE "user" SET report_frozen = TRUE WHERE id = $1',
    [reportedId],
  );

  res.status(201).json({
    ok: true,
    data: {
      reportId,
      message: 'Report submitted. The reported user\'s trusted badge is frozen pending review.',
    },
  });
});
