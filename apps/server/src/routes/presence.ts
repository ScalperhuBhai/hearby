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
import { signalLevel, printSimilarity, radioLevel, type RadioLevel } from '@hearby/shared';
import { freshPrints } from '../radio/radio.js';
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

  const USER_COLS = `u.handle, u.role, u.trade, u.verified_jobs, u.report_frozen, u.rating_sum, u.rating_count,
            (SELECT COUNT(*) FROM booking b WHERE b.worker_id = u.id
               AND b.state IN ('done','rated')) AS jobs_done`;
  const { rows: presRows } = await pool.query(
    `SELECT p.user_id, p.lat, p.lng, p.last_seen, ${USER_COLS}
     FROM presence p
     JOIN "user" u ON u.id = p.user_id
     WHERE p.geohash7 = ANY(ARRAY[${placeholders}]::text[])
       AND p.user_id != $1
       AND p.last_seen > now() - INTERVAL '5 minutes'`,
    [user.id, ...cells],
  );

  // RadioPrint: score every fresh print in this epoch against mine (levels only leave the server).
  const radio = new Map<string, { level: RadioLevel; score: number }>();
  const prints = await freshPrints();
  const mine = prints.get(user.id);
  if (mine) {
    for (const [uid, p] of prints) {
      if (uid === user.id) continue;
      const score = printSimilarity(mine, p);
      const level = radioLevel(score);
      if (level) radio.set(uid, { level, score });
    }
  }

  interface Cand { userId: string; row: Record<string, unknown>; band: ReturnType<typeof toDistanceBand> | null; dist: number }
  const cands = new Map<string, Cand>();
  for (const row of presRows) {
    const dist = distanceM({ lat: myLat, lng: myLng }, { lat: row['lat'] as number, lng: row['lng'] as number });
    if (dist <= 150) cands.set(row['user_id'] as string, { userId: row['user_id'] as string, row, band: toDistanceBand(dist), dist });  // include up to 150 m for display
  }
  // Radio neighbours that GPS did not place nearby (indoors, apartment blocks)
  const missing = [...radio.keys()].filter((id) => !cands.has(id));
  if (missing.length) {
    const { rows: extra } = await pool.query(
      `SELECT u.id AS user_id, ${USER_COLS} FROM "user" u WHERE u.id = ANY($1::uuid[])`,
      [missing],
    );
    for (const row of extra) {
      const level = radio.get(row['user_id'] as string)!.level;
      // A coarse band from the radio level, never a distance claim
      cands.set(row['user_id'] as string, { userId: row['user_id'] as string, row, band: level === 'building' ? '~20 m' : '~40 m', dist: level === 'building' ? 20 : 40 });
    }
  }

  const ordered = [...cands.values()].sort((x, y) => {
    const rx = radio.get(x.userId), ry = radio.get(y.userId);
    if (rx && !ry) return -1;
    if (!rx && ry) return 1;
    if (rx && ry && rx.score !== ry.score) return ry.score - rx.score;
    return x.dist - y.dist;
  });

  const people = ordered.map(({ userId, row, band }) => {
    const r = radio.get(userId);
    const vj = Number(row['verified_jobs'] ?? 0);
    return {
      handle: row['handle'] as string,
      role: row['role'] as string,
      trade: (row['trade'] as string | null) ?? null,
      distanceBand: band,
      jobs: Number(row['jobs_done'] ?? 0),
      verifiedJobs: vj,
      trustLevel: row['report_frozen'] ? 'new' : vj >= 10 ? 'trusted' : vj >= 1 ? 'building' : 'new',
      radioConfirmed: !!r,
      radioLevel: r ? r.level : null,
      // Average stars from present-verified ratings, one decimal; null until rated
      rating: Number(row['rating_count'] ?? 0) > 0 ? Math.round((Number(row['rating_sum']) / Number(row['rating_count'])) * 10) / 10 : null,
      // No lat, lng, phone, score or radio ids
    };
  });

  // Everyone listed is on the channel (seen in the last 5 minutes), plus you; live sockets can only add to that.
  const memberCount = Math.max(channelMemberCount(myGeohash), people.length + 1);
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
