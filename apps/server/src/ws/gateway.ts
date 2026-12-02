/**
 * ws/gateway.ts — /rt WebSocket gateway.
 *
 * Authentication: JWT from Authorization header or ?token= query param.
 * Handles: PING, CHANNEL_MSG, BOOKING_MSG.
 * Fan-outs: PRESENCE_JOINED/LEFT/UPDATED, JOB_OFFERED, BOOKING_UPDATED,
 *           BOOKING_EXPIRED, CHANNEL_MSG, BOOKING_MSG, MSG_REJECTED.
 *
 * Design: design.md § /rt WebSocket messages
 */

import { WebSocketServer, WebSocket } from 'ws';
import type { IncomingMessage } from 'node:http';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import type { DbPool } from '../db/pool.js';
import { logger } from '../logger.js';
import {
  registerConnection,
  removeConnection,
  sendToChannel,
  sendToUser,
  channelMemberCount,
} from './connections.js';
import { getPubSub } from './pubsub.js';
import { signalLevel } from '@hearby/shared';
import type { AuthUser } from '../middleware/auth.js';

export function createGateway(wss: WebSocketServer, pool: DbPool): void {
  wss.on('connection', async (ws: WebSocket, req: IncomingMessage) => {
    // --- Auth ---
    let user: AuthUser | null = null;
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const token =
        req.headers['authorization']?.replace(/^Bearer\s+/i, '') ??
        url.searchParams.get('token') ??
        null;

      if (!token) throw new Error('Missing token');
      const secret = process.env['JWT_SECRET'] ?? 'dev-secret-change-in-production';
      user = jwt.verify(token, secret) as AuthUser;
    } catch {
      ws.send(JSON.stringify({ type: 'ERROR', code: 'UNAUTHORIZED', message: 'Invalid token' }));
      ws.close(4001, 'Unauthorized');
      return;
    }

    // --- Load geohash7 from presence table ---
    let geohash7 = 'unknown';
    try {
      const { rows } = await pool.query(
        'SELECT geohash7 FROM presence WHERE user_id = $1',
        [user.id],
      );
      if (rows.length > 0) geohash7 = rows[0]!['geohash7'] as string;
    } catch {
      // Presence not yet set; they'll call POST /v1/presence soon
    }

    // --- Register ---
    registerConnection({ userId: user.id, handle: user.handle, role: user.role, trade: user.trade, geohash7, ws });

    // --- Announce presence ---
    const pubsub = await getPubSub();
    const memberCount = channelMemberCount(geohash7);
    const presJoined = JSON.stringify({
      type: 'PRESENCE_JOINED',
      userId: user.id,
      handle: user.handle,
      role: user.role,
    });
    await pubsub.publish(`channel:${geohash7}`, presJoined);

    const presUpdated = JSON.stringify({
      type: 'PRESENCE_UPDATED',
      memberCount,
      signalLevel: signalLevel(memberCount),
    });
    sendToChannel(geohash7, JSON.parse(presUpdated));

    // --- Subscribe to channel pub/sub ---
    const channelListener = (msg: string) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(msg);
    };
    pubsub.subscribe(`channel:${geohash7}`, channelListener);

    // --- Subscribe to user-specific pub/sub (offers, booking updates) ---
    const userListener = (msg: string) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(msg);
    };
    pubsub.subscribe(`user:${user.id}`, userListener);

    // --- Disconnect ---
    ws.on('close', async () => {
      removeConnection(user!.id);
      pubsub.unsubscribe(`channel:${geohash7}`, channelListener);
      pubsub.unsubscribe(`user:${user!.id}`, userListener);

      const afterCount = channelMemberCount(geohash7);
      const left = JSON.stringify({ type: 'PRESENCE_LEFT', userId: user!.id });
      await pubsub.publish(`channel:${geohash7}`, left);
      sendToChannel(geohash7, {
        type: 'PRESENCE_UPDATED',
        memberCount: afterCount,
        signalLevel: signalLevel(afterCount),
      });
    });

    // --- Messages ---
    ws.on('message', async (data) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(data.toString()) as Record<string, unknown>;
      } catch {
        ws.send(JSON.stringify({ type: 'ERROR', code: 'BAD_JSON', message: 'Invalid JSON' }));
        return;
      }

      switch (msg['type']) {
        case 'PING': {
          // Refresh DB presence TTL (best-effort)
          await pool.query(
            'UPDATE presence SET last_seen = now() WHERE user_id = $1',
            [user!.id],
          ).catch(() => { /* ignore */ });
          ws.send(JSON.stringify({ type: 'PRESENCE_UPDATED', memberCount: channelMemberCount(geohash7), signalLevel: signalLevel(channelMemberCount(geohash7)) }));
          break;
        }

        case 'CHANNEL_MSG': {
          const body = (msg['body'] as string | undefined)?.trim() ?? '';
          if (!body || body.length > 500) {
            ws.send(JSON.stringify({ type: 'MSG_REJECTED', code: 'INVALID_BODY', message: 'Body must be 1–500 chars' }));
            return;
          }
          const id = uuidv4();
          const sentAt = new Date().toISOString();
          await pool.query(
            `INSERT INTO channel_message (id, geohash7, sender_id, sender_handle, body, sent_at)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [id, geohash7, user!.id, user!.handle, body, sentAt],
          );
          const outMsg = JSON.stringify({
            type: 'CHANNEL_MSG',
            id,
            senderHandle: user!.handle,
            body,
            sentAt,
          });
          await pubsub.publish(`channel:${geohash7}`, outMsg);
          break;
        }

        case 'BOOKING_MSG': {
          const bookingId = msg['bookingId'] as string | undefined;
          const body = (msg['body'] as string | undefined)?.trim() ?? '';
          if (!bookingId || !body || body.length > 500) {
            ws.send(JSON.stringify({ type: 'MSG_REJECTED', code: 'INVALID_BODY', message: 'bookingId and body (1–500) required' }));
            return;
          }
          // Verify sender is a party
          const { rows } = await pool.query(
            'SELECT resident_id, worker_id FROM booking WHERE id = $1',
            [bookingId],
          );
          if (!rows.length) {
            ws.send(JSON.stringify({ type: 'MSG_REJECTED', code: 'NOT_FOUND', message: 'Booking not found' }));
            return;
          }
          const booking = rows[0]!;
          const residentId = booking['resident_id'] as string;
          const workerId = booking['worker_id'] as string;
          if (user!.id !== residentId && user!.id !== workerId) {
            ws.send(JSON.stringify({ type: 'MSG_REJECTED', code: 'FORBIDDEN', message: 'Not a party to this booking' }));
            return;
          }
          const otherId = user!.id === residentId ? workerId : residentId;
          const id = uuidv4();
          const sentAt = new Date().toISOString();
          await pool.query(
            `INSERT INTO booking_message (id, booking_id, sender_id, sender_handle, body, sent_at)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [id, bookingId, user!.id, user!.handle, body, sentAt],
          );
          const outMsg = JSON.stringify({
            type: 'BOOKING_MSG',
            id,
            bookingId,
            senderHandle: user!.handle,
            body,
            sentAt,
          });
          sendToUser(otherId, JSON.parse(outMsg));
          ws.send(outMsg);  // echo back to sender
          break;
        }

        default: {
          ws.send(JSON.stringify({ type: 'ERROR', code: 'UNKNOWN_TYPE', message: `Unknown message type: ${String(msg['type'])}` }));
        }
      }
    });

    ws.on('error', (err) => {
      logger.error({ err, userId: user?.id }, 'WebSocket error');
    });
  });
}
