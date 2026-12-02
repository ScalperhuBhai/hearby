/**
 * routes/demand.ts — Demand map routes.
 *
 * GET  /v1/demand — demand cells (privacy floor: job_count >= 3)
 *
 * Design: design.md § Table: demand_cell; requirements.md AC-12, US-17–US-19
 * Privacy: never return exact coordinates or user identifiers
 */

import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { getPool } from '../db/pool.js';
import { encode, neighbours } from '@hearby/shared';

export const demandRouter = Router();

const demandQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  trade: z.enum(['plumber', 'electrician', 'carpenter']).optional(),
});

demandRouter.get('/', requireAuth, async (req, res) => {
  const parsed = demandQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(422).json({ ok: false, error: { code: 'VALIDATION', message: parsed.error.message } });
    return;
  }
  const { lat, lng, trade } = parsed.data;
  const geohash7 = encode(lat, lng, 7);
  const cells = [geohash7, ...neighbours(geohash7)];
  const placeholders = cells.map((_, i) => `$${i + 1}`).join(',');

  const pool = await getPool();
  let query: string;
  let params: unknown[];

  if (trade) {
    query = `
      SELECT geohash7, trade, job_count, last_job_at
      FROM demand_cell
      WHERE geohash7 = ANY(ARRAY[${placeholders}]::text[])
        AND trade = $${cells.length + 1}
        AND job_count >= 3
      ORDER BY job_count DESC`;
    params = [...cells, trade];
  } else {
    query = `
      SELECT geohash7, trade, job_count, last_job_at
      FROM demand_cell
      WHERE geohash7 = ANY(ARRAY[${placeholders}]::text[])
        AND job_count >= 3
      ORDER BY job_count DESC`;
    params = [...cells];
  }

  const { rows } = await pool.query(query, params);

  res.json({
    ok: true,
    data: rows.map(r => ({
      geohash7: r['geohash7'],
      trade: r['trade'],
      jobCount: r['job_count'],
      lastJobAt: r['last_job_at'],
      // No exact coordinates or user identifiers
    })),
  });
});
