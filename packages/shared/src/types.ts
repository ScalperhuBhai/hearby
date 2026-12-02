/**
 * types.ts — Shared domain types for Hearby.
 *
 * All types are pure data shapes (no methods). Used by both the server and
 * the Expo app via the @hearby/shared package.
 *
 * Design: design.md § Data model, § /rt WebSocket messages
 */

import type { Paise, Trade } from './money.js';
import type { DistanceBand } from './geo.js';
import type { BookingState } from './booking.js';

// ---------------------------------------------------------------------------
// Primitive aliases
// ---------------------------------------------------------------------------

export type UUID = string;
export type ISOTimestamp = string; // ISO-8601 UTC

// ---------------------------------------------------------------------------
// Domain entities (mirror DB tables; no PII in exposed fields)
// ---------------------------------------------------------------------------

export interface User {
  readonly id: UUID;
  readonly handle: string;
  /** 'resident' | 'worker' | 'both' */
  readonly role: 'resident' | 'worker' | 'both';
  readonly trade: Trade | null;
  readonly ratingSum: number;
  readonly ratingCount: number;
  readonly createdAt: ISOTimestamp;
}

export interface Worker extends User {
  readonly role: 'worker' | 'both';
  readonly trade: Trade;
  /** Distance band to the requesting user. Never exact metres. AC-16 */
  readonly distanceBand: DistanceBand;
}

export interface Job {
  readonly id: UUID;
  readonly residentId: UUID;
  readonly trade: Trade;
  readonly description: string;
  readonly schedule: ISOTimestamp;
  readonly geohash7: string;
  readonly minPaise: Paise;
  readonly maxPaise: Paise;
  readonly state: BookingState;
  readonly isOutOfRange: boolean;
  readonly expiresAt: ISOTimestamp;
  readonly createdAt: ISOTimestamp;
}

export interface Offer {
  readonly id: UUID;
  readonly jobId: UUID;
  readonly workerId: UUID;
  readonly distanceBand: DistanceBand;
  readonly sentAt: ISOTimestamp;
  readonly acceptedAt: ISOTimestamp | null;
}

export interface Booking {
  readonly id: UUID;
  readonly jobId: UUID;
  readonly workerId: UUID;
  readonly pricePaise: Paise;
  readonly commissionPaise: Paise | null;
  readonly workerPayoutPaise: Paise | null;
  readonly isOutOfRange: boolean;
  readonly state: BookingState;
  readonly rating: number | null;
  readonly acceptedAt: ISOTimestamp | null;
  readonly onTheWayAt: ISOTimestamp | null;
  readonly arrivedAt: ISOTimestamp | null;
  readonly doneAt: ISOTimestamp | null;
  readonly ratedAt: ISOTimestamp | null;
  readonly cancelledAt: ISOTimestamp | null;
  readonly cancelledBy: 'resident' | 'worker' | null;
  readonly createdAt: ISOTimestamp;
}

export interface DemandCell {
  readonly geohash7: string;
  readonly trade: Trade;
  readonly jobCount: number;
  readonly lastJobAt: ISOTimestamp;
}

export interface ChannelMessage {
  readonly id: UUID;
  readonly geohash7: string;
  readonly senderHandle: string;
  readonly body: string;
  readonly sentAt: ISOTimestamp;
}

export interface BookingMessage {
  readonly id: UUID;
  readonly bookingId: UUID;
  readonly senderHandle: string;
  readonly body: string;
  readonly sentAt: ISOTimestamp;
}

// ---------------------------------------------------------------------------
// Signal level (AC-02)
// ---------------------------------------------------------------------------

/** Signal-meter level derived from channel member count. */
export type SignalLevel = 'none' | 'low' | 'medium' | 'strong';

/**
 * Compute signal level from member count.
 * AC-02: 0 = none, 1–2 = low, 3–5 = medium, 6+ = strong.
 */
export function signalLevel(memberCount: number): SignalLevel {
  if (memberCount <= 0) return 'none';
  if (memberCount <= 2) return 'low';
  if (memberCount <= 5) return 'medium';
  return 'strong';
}

// ---------------------------------------------------------------------------
// WebSocket message types (all SCREAMING_SNAKE_CASE)
// ---------------------------------------------------------------------------

/** All WebSocket message type constants. */
export const WsMessageType = {
  // Server → client
  PRESENCE_JOINED:  'PRESENCE_JOINED',
  PRESENCE_UPDATED: 'PRESENCE_UPDATED',
  PRESENCE_LEFT:    'PRESENCE_LEFT',
  JOB_OFFERED:      'JOB_OFFERED',
  BOOKING_UPDATED:  'BOOKING_UPDATED',
  BOOKING_EXPIRED:  'BOOKING_EXPIRED',
  CHANNEL_MSG:      'CHANNEL_MSG',
  BOOKING_MSG:      'BOOKING_MSG',
  MSG_REJECTED:     'MSG_REJECTED',
  ERROR:            'ERROR',
  // Client → server
  PING:             'PING',
} as const;

export type WsMessageType = (typeof WsMessageType)[keyof typeof WsMessageType];

// ---------------------------------------------------------------------------
// WebSocket message payloads
// ---------------------------------------------------------------------------

export interface WsPresenceJoined {
  readonly type: 'PRESENCE_JOINED';
  readonly userId: UUID;
  readonly handle: string;
  readonly role: User['role'];
  readonly distanceBand: DistanceBand;
}

export interface WsPresenceUpdated {
  readonly type: 'PRESENCE_UPDATED';
  readonly memberCount: number;
  readonly signalLevel: SignalLevel;
}

export interface WsPresenceLeft {
  readonly type: 'PRESENCE_LEFT';
  readonly userId: UUID;
}

export interface WsJobOffered {
  readonly type: 'JOB_OFFERED';
  readonly jobId: UUID;
  readonly trade: Trade;
  readonly description: string;
  readonly distanceBand: DistanceBand;
  readonly priceMinPaise: Paise;
  readonly priceMaxPaise: Paise;
  readonly expiresAt: ISOTimestamp;
}

export interface WsBookingUpdated {
  readonly type: 'BOOKING_UPDATED';
  readonly bookingId: UUID;
  readonly state: BookingState;
  /** Included only on 'accepted' state, only in the message sent to the worker. AC-17 */
  readonly residentAddress?: string;
}

export interface WsBookingExpired {
  readonly type: 'BOOKING_EXPIRED';
  readonly jobId: UUID;
}

export interface WsChannelMsg {
  readonly type: 'CHANNEL_MSG';
  readonly id: UUID;
  readonly senderHandle: string;
  readonly body: string;
  readonly sentAt: ISOTimestamp;
}

export interface WsBookingMsg {
  readonly type: 'BOOKING_MSG';
  readonly id: UUID;
  readonly bookingId: UUID;
  readonly senderHandle: string;
  readonly body: string;
  readonly sentAt: ISOTimestamp;
}

export interface WsMsgRejected {
  readonly type: 'MSG_REJECTED';
  readonly code: string;
  readonly message: string;
}

export interface WsError {
  readonly type: 'ERROR';
  readonly code: string;
  readonly message: string;
}

export type WsServerMessage =
  | WsPresenceJoined
  | WsPresenceUpdated
  | WsPresenceLeft
  | WsJobOffered
  | WsBookingUpdated
  | WsBookingExpired
  | WsChannelMsg
  | WsBookingMsg
  | WsMsgRejected
  | WsError;

// ---------------------------------------------------------------------------
// API response envelope
// ---------------------------------------------------------------------------

export type ApiOk<T> = { readonly ok: true; readonly data: T };
export type ApiErr = { readonly ok: false; readonly error: { readonly code: string; readonly message: string } };
export type ApiResponse<T> = ApiOk<T> | ApiErr;
