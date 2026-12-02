/**
 * routes/earnings.ts — Worker earnings route.
 *
 * GET /v1/earnings — today's payout and Hearby commission
 *
 * Design: design.md § Screen 7 — Worker earnings
 */

import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { getPool } from '../db/pool.js';

export const earningsRouter = Router();

earningsRouter.get('/', requireAuth, async (req, res) => {
  const user = req.user!;
  if (user.role !== 'worker' && user.role !== 'both') {
    res.status(403).json({ ok: false, error: { code: 'FORBIDDEN', message: 'Workers only' } });
    return;
  }

  const pool = await getPool();

  // Today's earnings
  const { rows: todayRows } = await pool.query(
    `SELECT
       COALESCE(SUM(worker_payout_paise), 0) AS today_payout,
       COALESCE(SUM(commission_paise), 0) AS today_commission,
       COUNT(*) AS today_jobs
     FROM booking
     WHERE worker_id = $1
       AND state = 'rated'
       AND rated_at >= CURRENT_DATE`,
    [user.id],
  );

  // All-time earnings
  const { rows: allRows } = await pool.query(
    `SELECT
       COALESCE(SUM(worker_payout_paise), 0) AS total_payout,
       COALESCE(SUM(commission_paise), 0) AS total_commission,
       COUNT(*) AS total_jobs
     FROM booking
     WHERE worker_id = $1
       AND state = 'rated'`,
    [user.id],
  );

  // Worker's trust level
  const { rows: userRows } = await pool.query(
    'SELECT verified_jobs, report_frozen, rating_sum, rating_count FROM "user" WHERE id = $1',
    [user.id],
  );
  const u = userRows[0] ?? {};

  const today = todayRows[0]!;
  const all = allRows[0]!;

  res.json({
    ok: true,
    data: {
      today: {
        payoutPaise: Number(today['today_payout']),
        commissionPaise: Number(today['today_commission']),
        jobCount: Number(today['today_jobs']),
      },
      allTime: {
        payoutPaise: Number(all['total_payout']),
        commissionPaise: Number(all['total_commission']),
        jobCount: Number(all['total_jobs']),
      },
      trustLevel: trustLevelLabel(Number(u['verified_jobs'] ?? 0), Boolean(u['report_frozen'])),
      verifiedJobs: Number(u['verified_jobs'] ?? 0),
      averageRating: u['rating_count'] ? (Number(u['rating_sum']) / Number(u['rating_count'])).toFixed(1) : null,
    },
  });
});

function trustLevelLabel(verifiedJobs: number, frozen: boolean): string {
  if (frozen) return 'new';
  if (verifiedJobs >= 10) return 'trusted';
  if (verifiedJobs >= 1) return 'building';
  return 'new';
}
