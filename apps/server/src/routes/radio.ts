/**
 * routes/radio.ts — RadioPrint.
 *
 * GET  /v1/radio/epoch  — current 15-minute epoch and key (same for all users)
 * POST /v1/radio/print  — upload a hashed print (rejects anything that looks like a raw id)
 *
 * Spec: .kiro/specs/radioprint/design.md §2.4
 */
import { Router } from 'express';
import { z } from 'zod';
import { containsRawId, MAX_PRINT_ENTRIES } from '@hearby/shared';
import { requireAuth } from '../middleware/auth.js';
import { getPool } from '../db/pool.js';
import { epochInfo, PRINT_TTL_MINUTES } from '../radio/radio.js';

export const radioRouter = Router();

radioRouter.get('/epoch', requireAuth, (_req, res) => {
  res.json({ ok: true, data: epochInfo() });
});

const printSchema = z.object({
  epoch: z.number().int(),
  entries: z.array(z.object({
    k: z.enum(['wifi', 'cell', 'ble']),
    h: z.string().regex(/^[0-9a-f]{16}$/),
    rssi: z.number().int().min(-120).max(0),
  }).strict()).min(1).max(MAX_PRINT_ENTRIES),
}).strict();

radioRouter.post('/print', requireAuth, async (req, res) => {
  // Privacy guard first: any string in the body that looks like a MAC or cell id rejects everything.
  if (containsRawId(req.body)) {
    res.status(422).json({ ok: false, error: { code: 'RAW_ID_REJECTED', message: 'Send hashed tokens only. Raw router or tower ids never leave the phone.' } });
    return;
  }
  const parsed = printSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ ok: false, error: { code: 'VALIDATION', message: 'Invalid print' } });
    return;
  }
  const { epoch, entries } = parsed.data;
  const now = epochInfo();
  if (epoch !== now.epoch) {
    res.status(409).json({ ok: false, error: { code: 'EPOCH_STALE', message: 'Fetch /v1/radio/epoch again' }, data: { epoch: now.epoch } });
    return;
  }
  const dedup = new Map<string, { h: string; k: string; rssi: number }>();
  for (const e of entries) {
    const p = dedup.get(e.h);
    if (!p || e.rssi > p.rssi) dedup.set(e.h, e);
  }
  const pool = await getPool();
  await pool.query(
    `INSERT INTO radio_print (user_id, epoch, entries, created_at) VALUES ($1, $2, $3::jsonb, now())
     ON CONFLICT (user_id) DO UPDATE SET epoch = EXCLUDED.epoch, entries = EXCLUDED.entries, created_at = now()`,
    [req.user!.id, epoch, JSON.stringify([...dedup.values()])],
  );
  res.json({ ok: true, data: { epoch, accepted: dedup.size, expiresInMinutes: PRINT_TTL_MINUTES } });
});
