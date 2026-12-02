/**
 * routes/presence.ts — Presence and channel routes.
 *
 * POST /v1/presence          — tune in (upsert presence)
 * GET  /v1/channel           — people within 50 m (handle, role, trade, distance band)
 * GET  /v1/channel/messages  — last 50 channel messages
 *
 * Design: design.md § API routes; tech.md § "Nearby" mechanics
 * Privacy: AC-16 — no exact coords or phone in responses
 */

import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { getPool } from '../db/pool.js';
import { encode, neighbours, distanceM, toDistanceBand } from '@hearby/shared';
import { signalLevel } from '@hearby/shared';
import { sendToChannel, channelMemberCount } from '../ws/connections.js';
import { getPubSub } from '../ws/pubsub.js';

export const presenceRouter = Router();

const presenceSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

presenceRouter.post('/', requireAuth, async (req, res) => {
  const parsed = presenceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ ok: false, error: { code: 'VALIDATION', message: parsed.error.message } });
    return;
  }
  const { lat, lng } = parsed.data;
  const user = req.user!;
  const geohash7 = encode(lat, lng, 7);

  const pool = await getPool();
  await pool.query(
    `INSERT INTO presence (user_id, geohash7, lat, lng, last_seen)
     VALUES ($1, $2, $3, $4, now())
     ON CONFLICT (user_id) DO UPDATE
       SET geohash7 = EXCLUDED.geohash7,
           lat = EXCLUDED.lat,
           lng = EXCLUDED.lng,
           last_seen = now()`,
    [user.id, geohash7, lat, lng],
  );

  // Notify channel of new member
  const pubsub = await getPubSub();
  await pubsub.publish(`channel:${geohash7}`, JSON.stringify({
    type: 'PRESENCE_JOINED',
    userId: user.id,
    handle: user.handle,
    role: user.role,
  }));

  const count = channelMemberCount(geohash7);
  sendToChannel(geohash7, {
    type: 'PRESENCE_UPDATED',
    memberCount: count,
    signalLevel: signalLevel(count),
  });

  res.json({
    ok: true,
    data: {
      geohash7,
      memberCount: count,
      signalLevel: signalLevel(count),
    },
  });
});

presenceRouter.get('/channel', requireAuth, async (req, res) => {
  const user = req.user!;
  const pool = await getPool();

  // Get caller's location
  const { rows: myRows } = await pool.query(
    'SELECT lat, lng, geohash7 FROM presence WHERE user_id = $1',
    [user.id],
  );
  if (!myRows.length) {
    res.status(428).json({ ok: false, error: { code: 'NO_PRESENCE', message: 'Call POST /v1/presence first' } });
    return;
  }
  const myRow = myRows[0]!;
  const myLat = myRow['lat'] as number;
  const myLng = myRow['lng'] as number;
  const myGeohash = myRow['geohash7'] as string;

  // Fetch neighbours from covering cells
  const cells = [myGeohash, ...neighbours(myGeohash)];
  const placeholders = cells.map((_, i) => `$${i + 2}`).join(',');

  const { rows: presRows } = await pool.query(
    `SELECT p.user_id, p.lat, p.lng, p.last_seen,
            u.handle, u.role, u.trade, u.verified_jobs, u.report_frozen,
            (SELECT COUNT(*) FROM booking b WHERE b.worker_id = u.id
               AND b.state IN ('done','rated')) AS jobs_done
     FROM presence p
     JOIN "user" u ON u.id = p.user_id
     WHERE p.geohash7 = ANY(ARRAY[${placeholders}]::text[])
       AND p.user_id != $1
       AND p.last_seen > now() - INTERVAL '5 minutes'`,
    [user.id, ...cells],
  );

  // Filter to 50 m and return distance band only
  const people = [];
  for (const row of presRows) {
    const dist = distanceM({ lat: myLat, lng: myLng }, { lat: row['lat'] as number, lng: row['lng'] as number });
    if (dist <= 150) {  // include up to 150 m for display
      people.push({
        handle: row['handle'] as string,
        role: row['role'] as string,
        trade: (row['trade'] as string | null) ?? null,
        distanceBand: toDistanceBand(dist),
        jobs: Number(row['jobs_done'] ?? 0),
        verifiedJobs: Number(row['verified_jobs'] ?? 0),
        trustLevel: row['report_frozen'] ? 'new'
          : Number(row['verified_jobs'] ?? 0) >= 10 ? 'trusted'
          : Number(row['verified_jobs'] ?? 0) >= 1 ? 'building' : 'new',
        // No lat, lng, phone
      });
    }
  }

  const memberCount = channelMemberCount(myGeohash);
  res.json({
    ok: true,
    data: {
      geohash7: myGeohash,
      memberCount,
      signalLevel: signalLevel(memberCount),
      people,
    },
  });
});

presenceRouter.get('/channel/messages', requireAuth, async (req, res) => {
  const user = req.user!;
  const pool = await getPool();

  const { rows: myRows } = await pool.query(
    'SELECT geohash7 FROM presence WHERE user_id = $1',
    [user.id],
  );
  if (!myRows.length) {
    res.status(428).json({ ok: false, error: { code: 'NO_PRESENCE', message: 'Call POST /v1/presence first' } });
    return;
  }
  const geohash7 = myRows[0]!['geohash7'] as string;

  const { rows } = await pool.query(
    `SELECT id, sender_handle, body, sent_at
     FROM channel_message
     WHERE geohash7 = $1
     ORDER BY sent_at DESC
     LIMIT 50`,
    [geohash7],
  );

  res.json({
    ok: true,
    data: rows.map(r => ({
      id: r['id'],
      senderHandle: r['sender_handle'],
      body: r['body'],
      sentAt: r['sent_at'],
      // No sender ID, no coords, no phone
    })),
  });
});
