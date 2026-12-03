/**
 * seed/seed.ts — Demo neighbourhood seed data.
 *
 * Creates ~12 residents and ~6 workers within 150 m of a generic Indian
 * residential block, plus each worker's past completed jobs (60) for trust and the demand map.
 *
 * Uses generic invented handles and descriptions only — no real people.
 * No third-party data or copyrighted content.
 *
 * Design: product.md § Demo neighbourhood affordance
 */

import { v4 as uuidv4 } from 'uuid';
import bcrypt from 'bcryptjs';
import { encode, toPaise, calcCommission, calcPayout } from '@hearby/shared';
import type { DbPool } from '../db/pool.js';
import { logger } from '../logger.js';

// A generic residential area in a mid-sized Indian city.
// Coordinates are plausible but not any specific person's address.
export const BASE_LAT = 19.0760;
export const BASE_LNG = 72.8777;

/** Handles of the seeded demo neighbourhood (kept 'online' in dev/demo mode). */
export const DEMO_HANDLES: readonly string[] = ['ananya_r', 'karthik_s', 'priya_m', 'suresh_b', 'deepa_n', 'vikram_p', 'lakshmi_v', 'mohan_t', 'shalini_k', 'arjun_d', 'revathi_j', 'ganesh_r', 'rajan_plumber', 'sunil_electric', 'babu_carpenter', 'jayesh_plumber', 'madhav_electric', 'ram_carpenter'];

/** The demo resident and worker a visitor plays (offsets in metres from the centre). */
export const DEMO_RESIDENT_HANDLE = 'ananya_r';
export const DEMO_WORKER_HANDLE = 'rajan_plumber';

// Residents: [handle, metres north, metres east]
const RESIDENTS: Array<[string, number, number]> = [
  ['ananya_r', 10, 15], ['karthik_s', 20, -10], ['priya_m', -5, 25], ['suresh_b', 30, 5],
  ['deepa_n', -15, -20], ['vikram_p', 40, 30], ['lakshmi_v', 8, -30], ['mohan_t', -25, 10],
  ['shalini_k', 50, -5], ['arjun_d', 15, 40], ['revathi_j', -35, -15], ['ganesh_r', 60, 20],
];

// Workers: [handle, trade, present-verified past jobs, metres north, metres east]
const WORKERS: Array<[string, 'plumber' | 'electrician' | 'carpenter', number, number, number]> = [
  ['rajan_plumber', 'plumber', 15, 12, 8],
  ['sunil_electric', 'electrician', 23, -8, 18],
  ['babu_carpenter', 'carpenter', 7, 22, -12],
  ['jayesh_plumber', 'plumber', 3, 35, 25],
  ['madhav_electric', 'electrician', 11, -18, -8],
  ['ram_carpenter', 'carpenter', 1, 45, 12],
];

const PAST_WORK: Record<'plumber' | 'electrician' | 'carpenter', string[]> = {
  plumber: ['Leaking tap in kitchen', 'Blocked drain', 'Hot water not working', 'Pipe burst in bathroom', 'Tap replacement',
    'Shower head blocked', 'Toilet cistern broken', 'Water pressure low', 'Mixer tap broken', 'RO filter needs change'],
  electrician: ['Circuit breaker tripped', 'Fan not working', 'Socket sparking', 'Light bulb replacement', 'Fuse blown',
    'Doorbell not ringing', 'Extension cord repair', 'MCB keeps tripping', 'Fan speed control broken', 'Tube light flickers'],
  carpenter: ['Door hinge broken', 'Wardrobe door stuck', 'Shelf collapsed', 'Window latch broken', 'Chair leg broken',
    'Cabinet hinge fix', 'Stair railing loose', 'Door alignment off', 'TV stand wobbly', 'Bookshelf assembly'],
};

/** Metres to degrees around a centre (1 m ≈ 0.000009° of latitude; longitude scaled by cos(lat)). */
function at(centreLat: number, centreLng: number, north: number, east: number): { lat: number; lng: number } {
  return {
    lat: centreLat + north * 0.000009,
    lng: centreLng + (east * 0.000009) / Math.cos((centreLat * Math.PI) / 180),
  };
}

export interface SeedOptions {
  /** Private demo neighbourhood id; omit for the shared seed used by `npm run seed`. */
  sandbox?: string;
  centreLat?: number;
  centreLng?: number;
}

/** Seed a demo neighbourhood. Returns handle → user id for the users of this neighbourhood. */
export async function runSeed(pool: DbPool, opts: SeedOptions = {}): Promise<Record<string, string>> {
  const sandbox = opts.sandbox ?? null;
  const cLat = opts.centreLat ?? BASE_LAT;
  const cLng = opts.centreLng ?? BASE_LNG;
  logger.info({ sandbox }, 'Seeding demo neighbourhood...');

  const passwordHash = await bcrypt.hash('demo1234', 10);

  const addUser = async (handle: string, role: 'resident' | 'worker', north: number, east: number,
    trade: string | null = null) => {
    const p = at(cLat, cLng, north, east);
    await pool.query(
      `INSERT INTO "user" (id, handle, password_hash, role, trade, verified, sandbox)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT DO NOTHING`,
      [uuidv4(), handle, passwordHash, role, trade, role === 'worker', sandbox],
    );
    const { rows } = await pool.query(
      'SELECT id FROM "user" WHERE handle = $1 AND sandbox IS NOT DISTINCT FROM $2', [handle, sandbox]);
    const id = rows[0]!['id'] as string;
    await pool.query(
      `INSERT INTO presence (user_id, geohash7, lat, lng)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id) DO NOTHING`,
      [id, encode(p.lat, p.lng, 7), p.lat, p.lng],
    );
    return id;
  };

  const ids: Record<string, string> = {};
  for (const [h, n, e] of RESIDENTS) ids[h] = await addUser(h, 'resident', n, e);
  for (const [h, trade, , n, e] of WORKERS) ids[h] = await addUser(h, 'worker', n, e, trade);

  // Seed history only once per neighbourhood (re-running `npm run seed` must not double it).
  const { rows: had } = await pool.query(
    'SELECT COUNT(*)::int AS n FROM booking WHERE worker_id = $1', [ids[DEMO_WORKER_HANDLE]]);
  if (Number(had[0]?.['n'] ?? 0) === 0) {
    // --- Past jobs: each worker's present-verified count is exactly the jobs seeded for them ---
    let k = 0;
    for (const [worker, trade, count] of WORKERS) {
      for (let i = 0; i < count; i++, k++) {
        const resident = RESIDENTS[k % RESIDENTS.length]![0];
        const description = PAST_WORK[trade][i % PAST_WORK[trade].length]!;
        // Spread the jobs over the block, within ~60 m of the centre
        const p = at(cLat, cLng, ((k * 7) % 11 - 5) * 10, ((k * 5) % 9 - 4) * 12);
        const daysAgo = 1 + ((k * 3) % 45);
        const rating = (k % 5 === 4) ? 4 : 5;
        const pricePaise = toPaise(30_000 + ((k * 7) % 6) * 5_000);  // ₹300–₹550
        const commissionPaise = calcCommission(pricePaise, false);
        const workerPayoutPaise = calcPayout(pricePaise, false);
        const geohash7 = encode(p.lat, p.lng, 7);
        const createdAt = new Date(Date.now() - daysAgo * 86_400_000).toISOString();

        const jobId = uuidv4();
        await pool.query(
          `INSERT INTO job (id, resident_id, trade, description, schedule, geohash7, lat, lng,
                            price_min_paise, price_max_paise, state, is_out_of_range, expires_at,
                            created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'done', FALSE, $5, $11)`,
          [jobId, ids[resident], trade, description, createdAt, geohash7, p.lat, p.lng, pricePaise, pricePaise, createdAt],
        );
        const bookingId = uuidv4();
        await pool.query(
          `INSERT INTO booking (id, job_id, worker_id, resident_id, price_paise,
                                commission_paise, worker_payout_paise, is_out_of_range,
                                state, rating, accepted_at, on_the_way_at, arrived_at, done_at, rated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE, 'rated', $8, $9, $9, $9, $9, $9)`,
          [bookingId, jobId, ids[worker], ids[resident], pricePaise, commissionPaise, workerPayoutPaise, rating, createdAt],
        );
        // Presence proof so the booking counts as present-verified
        await pool.query(
          `INSERT INTO presence_proof (id, booking_id, method, strength, created_at)
           VALUES ($1, $2, 'code', 1.0, $3)`,
          [uuidv4(), bookingId, createdAt],
        );
        await pool.query(
          `INSERT INTO demand_cell (geohash7, trade, job_count, last_job_at)
           VALUES ($1, $2, 1, $3)
           ON CONFLICT (geohash7, trade) DO UPDATE
             SET job_count = demand_cell.job_count + 1,
                 last_job_at = GREATEST(demand_cell.last_job_at, EXCLUDED.last_job_at)`,
          [geohash7, trade, createdAt],
        );
      }
    }
    // Trust and stars come from the seeded history, so every number on screen adds up.
    await pool.query(
      `UPDATE "user" u SET
         verified_jobs = s.n, rating_count = s.n, rating_sum = s.stars
       FROM (SELECT worker_id, COUNT(*)::int AS n, COALESCE(SUM(rating), 0)::int AS stars
               FROM booking WHERE state = 'rated' GROUP BY worker_id) s
       WHERE u.id = s.worker_id AND u.sandbox IS NOT DISTINCT FROM $1`,
      [sandbox],
    );
  }

  logger.info({ sandbox }, 'Demo neighbourhood seeded');
  return ids;
}

// Allow direct execution: `npm run seed -w apps/server`
const isMain = process.argv[1]?.endsWith('seed.js');
if (isMain) {
  import('../db/pool.js').then(({ getPool }) => getPool()).then(async (pool) => {
    const { runMigrations } = await import('../db/migrate.js');
    await runMigrations(pool);
    await runSeed(pool);
    logger.info('Seed complete');
    process.exit(0);
  }).catch(err => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
}
