/**
 * ws/connections.ts — In-memory registry of active WebSocket connections.
 *
 * Tracks which users are connected, what geohash7 they're on, and
 * provides fan-out helpers.
 */

import type WebSocket from 'ws';

export interface ConnectedUser {
  userId: string;
  handle: string;
  role: 'resident' | 'worker' | 'both';
  trade: string | null;
  geohash7: string;
  ws: WebSocket;
}

const connections = new Map<string, ConnectedUser>();  // userId → ConnectedUser

export function registerConnection(user: ConnectedUser): void {
  connections.set(user.userId, user);
}

export function removeConnection(userId: string): void {
  connections.delete(userId);
}

export function getConnection(userId: string): ConnectedUser | undefined {
  return connections.get(userId);
}

export function updateGeohash(userId: string, geohash7: string): void {
  const conn = connections.get(userId);
  if (conn) conn.geohash7 = geohash7;
}

/** Fan-out a JSON message to all connections on a given geohash7. */
export function sendToChannel(geohash7: string, message: unknown): void {
  const json = JSON.stringify(message);
  for (const conn of connections.values()) {
    if (conn.geohash7 === geohash7 && conn.ws.readyState === 1 /* OPEN */) {
      conn.ws.send(json);
    }
  }
}

/** Send a JSON message to a specific user. */
export function sendToUser(userId: string, message: unknown): void {
  const conn = connections.get(userId);
  if (conn && conn.ws.readyState === 1 /* OPEN */) {
    conn.ws.send(JSON.stringify(message));
  }
}

/** Count active connections on a geohash7. */
export function channelMemberCount(geohash7: string): number {
  let count = 0;
  for (const conn of connections.values()) {
    if (conn.geohash7 === geohash7) count++;
  }
  return count;
}

/** All connections on a geohash7 (for offer fan-out). */
export function channelConnections(geohash7: string): ConnectedUser[] {
  return Array.from(connections.values()).filter(c => c.geohash7 === geohash7);
}

/** All connections for a set of userIds. */
export function connectionsForUsers(userIds: string[]): ConnectedUser[] {
  const set = new Set(userIds);
  return Array.from(connections.values()).filter(c => set.has(c.userId));
}
