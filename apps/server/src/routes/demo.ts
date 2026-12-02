/**
 * routes/demo.ts — Demo neighbourhood management.
 *
 * POST /v1/demo/reset — resets demo data to seed state (non-production only)
 *
 * Design: product.md § Demo neighbourhood affordance
 */

import { Router } from 'express';
import { getPool } from '../db/pool.js';
import { logger } from '../logger.js';

export const demoRouter = Router();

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
