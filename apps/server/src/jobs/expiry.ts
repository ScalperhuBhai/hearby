/**
 * jobs/expiry.ts — Offer expiry background job.
 *
 * Runs every 30 seconds:
 * - If job is 'offered' and older than 2 min → dispatch second wave (50–150 m)
 * - If job is 'posted'|'offered' and older than 10 min → expire it
 *
 * Design: tech.md § Booking state machine; requirements.md AC-04, AC-09
 */

import type { DbPool } from '../db/pool.js';
import { dispatchOffers } from '../routes/jobs.js';
import { sendToUser } from '../ws/connections.js';
import { getPubSub } from '../ws/pubsub.js';
import { logger } from '../logger.js';
import { purgeExpiredPrints } from '../radio/radio.js';
import { DEMO_HANDLES } from '../seed/seed.js';
import { purgeSandboxes } from '../routes/demo.js';

let lastSandboxPurge = 0;

export function startExpiryJob(pool: DbPool): NodeJS.Timeout {
  return setInterval(() => runExpiryCheck(pool), 30_000);
}

export async function runExpiryCheck(pool: DbPool): Promise<void> {
  try {
    await purgeExpiredPrints();
    // Demo neighbourhood keep-alive: seeded neighbours stay "on the channel" (off in production).
    if (process.env['NODE_ENV'] !== 'production' && process.env['DEMO_KEEPALIVE'] !== '0') {
      await pool.query(
        `UPDATE presence SET last_seen = now()
         WHERE user_id IN (SELECT id FROM "user" WHERE handle = ANY($1::text[]))`,
        [DEMO_HANDLES as string[]],
      );
    }
    // Private demo neighbourhoods: their seeded neighbours stay on the channel while the sandbox lives.
    await pool.query(
      `UPDATE presence SET last_seen = now()
       WHERE user_id IN (SELECT id FROM "user" WHERE sandbox IS NOT NULL)`,
    );
    if (Date.now() - lastSandboxPurge > 10 * 60_000) {
      lastSandboxPurge = Date.now();
      const n = await purgeSandboxes(pool);
      if (n) logger.info({ purged: n }, 'Expired demo sandboxes deleted');
    }

    // Second wave: offered jobs older than 2 min that haven't sent wave 2
    const { rows: wave2Jobs } = await pool.query(
      `SELECT id, geohash7, lat, lng, trade
       FROM job
       WHERE state = 'offered'
         AND offer_wave = 1
         AND created_at < now() - INTERVAL '2 minutes'
         AND expires_at > now()`,
    );

    for (const job of wave2Jobs) {
      logger.info({ jobId: job['id'] }, 'Dispatching second-wave offers');
      await dispatchOffers(
        pool,
        job['id'] as string,
        job['geohash7'] as string,
        job['lat'] as number,
        job['lng'] as number,
        job['trade'] as string,
        2,
      ).catch(err => logger.error({ err, jobId: job['id'] }, 'Second wave failed'));
    }

    // Expire: jobs older than 10 min with no accept
    const { rows: expiredJobs } = await pool.query(
      `SELECT j.id, j.resident_id
       FROM job j
       WHERE j.state IN ('posted','offered')
         AND j.expires_at < now()`,
    );

    for (const job of expiredJobs) {
      logger.info({ jobId: job['id'] }, 'Expiring job');
      await pool.query(
        `UPDATE job SET state = 'expired' WHERE id = $1`,
        [job['id']],
      );
      const residentId = job['resident_id'] as string;
      const pubsub = await getPubSub();
      await pubsub.publish(`user:${residentId}`, JSON.stringify({
        type: 'BOOKING_EXPIRED',
        jobId: job['id'],
      }));
      sendToUser(residentId, { type: 'BOOKING_EXPIRED', jobId: job['id'] });
    }
  } catch (err) {
    logger.error({ err }, 'Expiry check failed');
  }
}
