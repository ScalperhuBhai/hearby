/**
 * seed/seed.ts — Demo neighbourhood seed data.
 *
 * Creates ~12 residents and ~6 workers within 150 m of a generic Indian
 * residential block, plus 30 past completed jobs for the demand map.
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
const BASE_LAT = 19.0760;   // roughly central India latitude
const BASE_LNG = 72.8777;   // roughly central India longitude

/** Offset in degrees: ~1 m ≈ 0.000009 degrees latitude */
function offsetCoord(base: number, metres: number): number {
  return base + (metres * 0.000009);
}

/** Handles of the seeded demo neighbourhood (kept 'online' in dev/demo mode). */
export const DEMO_HANDLES: readonly string[] = ['ananya_r', 'karthik_s', 'priya_m', 'suresh_b', 'deepa_n', 'vikram_p', 'lakshmi_v', 'mohan_t', 'shalini_k', 'arjun_d', 'revathi_j', 'ganesh_r', 'rajan_plumber', 'sunil_electric', 'babu_carpenter', 'jayesh_plumber', 'madhav_electric', 'ram_carpenter'];

export async function runSeed(pool: DbPool): Promise<void> {
  logger.info('Seeding demo neighbourhood...');

  const passwordHash = await bcrypt.hash('demo1234', 10);

  // --- Residents ---
  const residents = [
    { handle: 'ananya_r', role: 'resident' as const, lat: offsetCoord(BASE_LAT, 10), lng: offsetCoord(BASE_LNG, 15) },
    { handle: 'karthik_s', role: 'resident' as const, lat: offsetCoord(BASE_LAT, 20), lng: offsetCoord(BASE_LNG, -10) },
    { handle: 'priya_m', role: 'resident' as const, lat: offsetCoord(BASE_LAT, -5), lng: offsetCoord(BASE_LNG, 25) },
    { handle: 'suresh_b', role: 'resident' as const, lat: offsetCoord(BASE_LAT, 30), lng: offsetCoord(BASE_LNG, 5) },
    { handle: 'deepa_n', role: 'resident' as const, lat: offsetCoord(BASE_LAT, -15), lng: offsetCoord(BASE_LNG, -20) },
    { handle: 'vikram_p', role: 'resident' as const, lat: offsetCoord(BASE_LAT, 40), lng: offsetCoord(BASE_LNG, 30) },
    { handle: 'lakshmi_v', role: 'resident' as const, lat: offsetCoord(BASE_LAT, 8), lng: offsetCoord(BASE_LNG, -30) },
    { handle: 'mohan_t', role: 'resident' as const, lat: offsetCoord(BASE_LAT, -25), lng: offsetCoord(BASE_LNG, 10) },
    { handle: 'shalini_k', role: 'resident' as const, lat: offsetCoord(BASE_LAT, 50), lng: offsetCoord(BASE_LNG, -5) },
    { handle: 'arjun_d', role: 'resident' as const, lat: offsetCoord(BASE_LAT, 15), lng: offsetCoord(BASE_LNG, 40) },
    { handle: 'revathi_j', role: 'resident' as const, lat: offsetCoord(BASE_LAT, -35), lng: offsetCoord(BASE_LNG, -15) },
    { handle: 'ganesh_r', role: 'resident' as const, lat: offsetCoord(BASE_LAT, 60), lng: offsetCoord(BASE_LNG, 20) },
  ];

  // --- Workers ---
  const workers = [
    { handle: 'rajan_plumber', role: 'worker' as const, trade: 'plumber' as const, verifiedJobs: 15, lat: offsetCoord(BASE_LAT, 12), lng: offsetCoord(BASE_LNG, 8) },
    { handle: 'sunil_electric', role: 'worker' as const, trade: 'electrician' as const, verifiedJobs: 23, lat: offsetCoord(BASE_LAT, -8), lng: offsetCoord(BASE_LNG, 18) },
    { handle: 'babu_carpenter', role: 'worker' as const, trade: 'carpenter' as const, verifiedJobs: 7, lat: offsetCoord(BASE_LAT, 22), lng: offsetCoord(BASE_LNG, -12) },
    { handle: 'jayesh_plumber', role: 'worker' as const, trade: 'plumber' as const, verifiedJobs: 3, lat: offsetCoord(BASE_LAT, 35), lng: offsetCoord(BASE_LNG, 25) },
    { handle: 'madhav_electric', role: 'worker' as const, trade: 'electrician' as const, verifiedJobs: 11, lat: offsetCoord(BASE_LAT, -18), lng: offsetCoord(BASE_LNG, -8) },
    { handle: 'ram_carpenter', role: 'worker' as const, trade: 'carpenter' as const, verifiedJobs: 1, lat: offsetCoord(BASE_LAT, 45), lng: offsetCoord(BASE_LNG, 12) },
  ];

  const userIds: Record<string, string> = {};

  for (const r of residents) {
    const id = uuidv4();
    userIds[r.handle] = id;
    await pool.query(
      `INSERT INTO "user" (id, handle, password_hash, role) VALUES ($1, $2, $3, $4)
       ON CONFLICT (handle) DO NOTHING`,
      [id, r.handle, passwordHash, r.role],
    );
    const geohash7 = encode(r.lat, r.lng, 7);
    await pool.query(
      `INSERT INTO presence (user_id, geohash7, lat, lng)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id) DO NOTHING`,
      [id, geohash7, r.lat, r.lng],
    );
  }

  for (const w of workers) {
    const id = uuidv4();
    userIds[w.handle] = id;
    await pool.query(
      `INSERT INTO "user" (id, handle, password_hash, role, trade, verified, verified_jobs, rating_sum, rating_count)
       VALUES ($1, $2, $3, $4, $5, TRUE, $6, $7, $8)
       ON CONFLICT (handle) DO NOTHING`,
      [id, w.handle, passwordHash, w.role, w.trade, w.verifiedJobs,
       w.verifiedJobs * 4, w.verifiedJobs],  // avg rating ~4.0
    );
    const geohash7 = encode(w.lat, w.lng, 7);
    await pool.query(
      `INSERT INTO presence (user_id, geohash7, lat, lng)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id) DO NOTHING`,
      [id, geohash7, w.lat, w.lng],
    );
  }

  // --- Past jobs (for demand map) ---
  const pastJobs: Array<{
    resident: string; worker: string; trade: string;
    description: string; lat: number; lng: number;
    daysAgo: number;
  }> = [
    { resident: 'ananya_r', worker: 'rajan_plumber', trade: 'plumber', description: 'Leaking tap in kitchen', lat: BASE_LAT, lng: BASE_LNG, daysAgo: 3 },
    { resident: 'karthik_s', worker: 'sunil_electric', trade: 'electrician', description: 'Circuit breaker tripped', lat: BASE_LAT + 0.0001, lng: BASE_LNG, daysAgo: 5 },
    { resident: 'priya_m', worker: 'babu_carpenter', trade: 'carpenter', description: 'Door hinge broken', lat: BASE_LAT, lng: BASE_LNG + 0.0001, daysAgo: 2 },
    { resident: 'suresh_b', worker: 'rajan_plumber', trade: 'plumber', description: 'Blocked drain', lat: BASE_LAT - 0.0001, lng: BASE_LNG, daysAgo: 7 },
    { resident: 'deepa_n', worker: 'sunil_electric', trade: 'electrician', description: 'Fan not working', lat: BASE_LAT, lng: BASE_LNG - 0.0001, daysAgo: 1 },
    { resident: 'vikram_p', worker: 'babu_carpenter', trade: 'carpenter', description: 'Wardrobe door stuck', lat: BASE_LAT + 0.0002, lng: BASE_LNG, daysAgo: 4 },
    { resident: 'lakshmi_v', worker: 'jayesh_plumber', trade: 'plumber', description: 'Hot water not working', lat: BASE_LAT, lng: BASE_LNG + 0.0002, daysAgo: 6 },
    { resident: 'mohan_t', worker: 'madhav_electric', trade: 'electrician', description: 'Socket sparking', lat: BASE_LAT - 0.0002, lng: BASE_LNG, daysAgo: 8 },
    { resident: 'shalini_k', worker: 'ram_carpenter', trade: 'carpenter', description: 'Shelf collapsed', lat: BASE_LAT, lng: BASE_LNG - 0.0002, daysAgo: 9 },
    { resident: 'arjun_d', worker: 'rajan_plumber', trade: 'plumber', description: 'Pipe burst in bathroom', lat: BASE_LAT + 0.0003, lng: BASE_LNG, daysAgo: 10 },
    { resident: 'revathi_j', worker: 'sunil_electric', trade: 'electrician', description: 'Light bulb replacement', lat: BASE_LAT, lng: BASE_LNG + 0.0003, daysAgo: 11 },
    { resident: 'ganesh_r', worker: 'babu_carpenter', trade: 'carpenter', description: 'Window latch broken', lat: BASE_LAT - 0.0003, lng: BASE_LNG, daysAgo: 12 },
    { resident: 'ananya_r', worker: 'sunil_electric', trade: 'electrician', description: 'Fuse blown', lat: BASE_LAT, lng: BASE_LNG, daysAgo: 13 },
    { resident: 'karthik_s', worker: 'jayesh_plumber', trade: 'plumber', description: 'Tap replacement', lat: BASE_LAT + 0.00015, lng: BASE_LNG, daysAgo: 14 },
    { resident: 'priya_m', worker: 'madhav_electric', trade: 'electrician', description: 'Doorbell not ringing', lat: BASE_LAT, lng: BASE_LNG + 0.00015, daysAgo: 15 },
    { resident: 'suresh_b', worker: 'ram_carpenter', trade: 'carpenter', description: 'Chair leg broken', lat: BASE_LAT - 0.00015, lng: BASE_LNG, daysAgo: 16 },
    { resident: 'deepa_n', worker: 'rajan_plumber', trade: 'plumber', description: 'Shower head blocked', lat: BASE_LAT, lng: BASE_LNG - 0.00015, daysAgo: 17 },
    { resident: 'vikram_p', worker: 'sunil_electric', trade: 'electrician', description: 'Extension cord repair', lat: BASE_LAT + 0.00025, lng: BASE_LNG, daysAgo: 18 },
    { resident: 'lakshmi_v', worker: 'babu_carpenter', trade: 'carpenter', description: 'Cabinet hinge fix', lat: BASE_LAT, lng: BASE_LNG + 0.00025, daysAgo: 19 },
    { resident: 'mohan_t', worker: 'rajan_plumber', trade: 'plumber', description: 'Toilet cistern broken', lat: BASE_LAT - 0.00025, lng: BASE_LNG, daysAgo: 20 },
    { resident: 'shalini_k', worker: 'madhav_electric', trade: 'electrician', description: 'MCB keeps tripping', lat: BASE_LAT, lng: BASE_LNG - 0.00025, daysAgo: 21 },
    { resident: 'arjun_d', worker: 'ram_carpenter', trade: 'carpenter', description: 'Stair railing loose', lat: BASE_LAT + 0.00035, lng: BASE_LNG, daysAgo: 22 },
    { resident: 'revathi_j', worker: 'jayesh_plumber', trade: 'plumber', description: 'Water pressure low', lat: BASE_LAT, lng: BASE_LNG + 0.00035, daysAgo: 23 },
    { resident: 'ganesh_r', worker: 'sunil_electric', trade: 'electrician', description: 'Fan speed control broken', lat: BASE_LAT - 0.00035, lng: BASE_LNG, daysAgo: 24 },
    { resident: 'ananya_r', worker: 'babu_carpenter', trade: 'carpenter', description: 'Door alignment off', lat: BASE_LAT, lng: BASE_LNG, daysAgo: 25 },
    { resident: 'karthik_s', worker: 'rajan_plumber', trade: 'plumber', description: 'Mixer tap broken', lat: BASE_LAT + 0.0004, lng: BASE_LNG, daysAgo: 26 },
    { resident: 'priya_m', worker: 'madhav_electric', trade: 'electrician', description: 'Tube light flickers', lat: BASE_LAT, lng: BASE_LNG + 0.0004, daysAgo: 27 },
    { resident: 'suresh_b', worker: 'babu_carpenter', trade: 'carpenter', description: 'TV stand wobbly', lat: BASE_LAT - 0.0004, lng: BASE_LNG, daysAgo: 28 },
    { resident: 'deepa_n', worker: 'jayesh_plumber', trade: 'plumber', description: 'RO filter needs change', lat: BASE_LAT, lng: BASE_LNG - 0.0004, daysAgo: 29 },
    { resident: 'vikram_p', worker: 'ram_carpenter', trade: 'carpenter', description: 'Bookshelf assembly', lat: BASE_LAT + 0.0005, lng: BASE_LNG, daysAgo: 30 },
  ];

  // Re-read actual IDs from DB (in case of ON CONFLICT DO NOTHING)
  const { rows: allUsers } = await pool.query('SELECT id, handle FROM "user"');
  const dbIds: Record<string, string> = {};
  for (const u of allUsers) {
    dbIds[u['handle'] as string] = u['id'] as string;
  }

  for (const job of pastJobs) {
    const residentId = dbIds[job.resident];
    const workerId = dbIds[job.worker];
    if (!residentId || !workerId) continue;

    const pricePaise = toPaise(50_000);  // 500 INR
    const commissionPaise = calcCommission(pricePaise, false);
    const workerPayoutPaise = calcPayout(pricePaise, false);
    const geohash7 = encode(job.lat, job.lng, 7);
    const createdAt = new Date(Date.now() - job.daysAgo * 86_400_000);

    const jobId = uuidv4();
    await pool.query(
      `INSERT INTO job (id, resident_id, trade, description, schedule, geohash7, lat, lng,
                        price_min_paise, price_max_paise, state, is_out_of_range, expires_at,
                        created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'done', FALSE, $5, $11)`,
      [jobId, residentId, job.trade, job.description, createdAt.toISOString(),
       geohash7, job.lat, job.lng, pricePaise, pricePaise, createdAt.toISOString()],
    );

    const bookingId = uuidv4();
    await pool.query(
      `INSERT INTO booking (id, job_id, worker_id, resident_id, price_paise,
                            commission_paise, worker_payout_paise, is_out_of_range,
                            state, rating, accepted_at, on_the_way_at, arrived_at, done_at, rated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE, 'rated', 5, $8, $8, $8, $8, $8)`,
      [bookingId, jobId, workerId, residentId, pricePaise,
       commissionPaise, workerPayoutPaise, createdAt.toISOString()],
    );

    // Add presence proof so the booking counts as present-verified
    await pool.query(
      `INSERT INTO presence_proof (id, booking_id, method, strength, created_at)
       VALUES ($1, $2, 'code', 1.0, $3)`,
      [uuidv4(), bookingId, createdAt.toISOString()],
    );

    // Upsert demand cell
    await pool.query(
      `INSERT INTO demand_cell (geohash7, trade, job_count, last_job_at)
       VALUES ($1, $2, 1, $3)
       ON CONFLICT (geohash7, trade) DO UPDATE
         SET job_count = demand_cell.job_count + 1,
             last_job_at = EXCLUDED.last_job_at`,
      [geohash7, job.trade, createdAt.toISOString()],
    );
  }

  logger.info('Demo neighbourhood seeded');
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
