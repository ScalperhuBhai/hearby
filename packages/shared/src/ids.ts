/**
 * ids.ts — Rotating discovery IDs for BLE privacy.
 *
 * Pure TypeScript; uses only the Web Crypto API (available in Node 15+ and
 * all modern browsers). No I/O, no external deps.
 *
 * Requirements: US-24, AC-18
 * Design: design.md § Security notes, tech.md § "Nearby" mechanics
 *
 * Algorithm:
 *   epoch    = floor(Date.now() / ROTATION_MS)        — changes every 15 min
 *   bleId    = HMAC-SHA256(serverKey, userId + epoch)  — truncated to 16 hex chars
 *
 * Properties:
 *   - IDs differ across epochs for the same user.
 *   - IDs differ across users in the same epoch (with overwhelming probability).
 *   - Only the server (which holds serverKey) can map an ID back to a userId.
 *   - Clients never see serverKey.
 */

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** ID rotation interval: 15 minutes in milliseconds. AC-18 */
export const ROTATION_MS = 15 * 60 * 1000;

/** Minimum time before a rotation request is accepted (14 min). */
export const MIN_REISSUE_GAP_MS = 14 * 60 * 1000;

/** Length (in hex chars) of the truncated HMAC output used as the BLE ID. */
const BLE_ID_HEX_LENGTH = 32; // 128 bits

// ---------------------------------------------------------------------------
// Epoch helper
// ---------------------------------------------------------------------------

/**
 * Return the current 15-minute epoch number.
 *
 * epoch = floor(timestampMs / ROTATION_MS)
 */
export function currentEpoch(nowMs: number = Date.now()): number {
  return Math.floor(nowMs / ROTATION_MS);
}

// ---------------------------------------------------------------------------
// HMAC-SHA256 BLE ID generation (async, uses Web Crypto)
// ---------------------------------------------------------------------------

/**
 * Derive a rotating BLE ID for a user in a given epoch.
 *
 * bleId = hex(HMAC-SHA256(serverKey, userId + ":" + epoch))[0..31]
 *
 * @param serverKeyBytes  Raw 32-byte server secret (Uint8Array).
 * @param userId          User UUID string.
 * @param epoch           15-minute epoch number. Defaults to currentEpoch().
 * @returns               32-character hex string (128-bit truncated HMAC).
 */
export async function deriveBleId(
  serverKeyBytes: Uint8Array,
  userId: string,
  epoch: number = currentEpoch(),
): Promise<string> {
  const crypto = await getCrypto();
  const key = await crypto.subtle.importKey(
    'raw',
    serverKeyBytes.buffer.slice(serverKeyBytes.byteOffset, serverKeyBytes.byteOffset + serverKeyBytes.byteLength) as ArrayBuffer,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );

  const message = `${userId}:${epoch}`;
  const msgBytes = new TextEncoder().encode(message);
  const signature = await crypto.subtle.sign('HMAC', key, msgBytes);

  const hex = Array.from(new Uint8Array(signature))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');

  return hex.slice(0, BLE_ID_HEX_LENGTH);
}

// ---------------------------------------------------------------------------
// Reverse mapping (server-side only)
// ---------------------------------------------------------------------------

/**
 * Given a heard BLE ID and a list of candidate (userId, epoch) pairs,
 * find the userId whose derived ID matches.
 *
 * Returns the matching userId, or null if none found.
 *
 * In production the server holds a window of [currentEpoch - 1, currentEpoch]
 * to handle edge-of-epoch timing.
 */
export async function resolveBleId(
  serverKeyBytes: Uint8Array,
  heardId: string,
  candidates: ReadonlyArray<{ userId: string; epoch: number }>,
): Promise<string | null> {
  for (const { userId, epoch } of candidates) {
    const derived = await deriveBleId(serverKeyBytes, userId, epoch);
    if (derived === heardId) return userId;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Synchronous HMAC using a pre-computed lookup (for property tests only)
// ---------------------------------------------------------------------------

/**
 * A simple synchronous ID derivation used in property-based tests where
 * async is inconvenient. Uses a deterministic hash-like function over the
 * input bytes. NOT cryptographically secure; test/offline use only.
 *
 * Uses a simple but collision-resistant FNV-1a-inspired 256-bit hash.
 *
 * @internal
 */
export function deriveBleIdSync(
  serverKeyBytes: Uint8Array,
  userId: string,
  epoch: number = currentEpoch(),
): string {
  const message = `${userId}:${epoch}`;
  const msgBytes = new TextEncoder().encode(message);

  // Build a 32-byte output via iterated mixing of key + message + position.
  // Uses multiple distinct seeds per output byte to ensure epoch changes
  // produce distinct outputs even for degenerate (all-zero) inputs.
  const output = new Uint8Array(32);
  const keyLen = serverKeyBytes.length;
  const msgLen = msgBytes.length;

  // FNV-1a constants (32-bit)
  const FNV_PRIME   = 16777619;
  const FNV_OFFSET  = 2166136261;

  for (let i = 0; i < 32; i++) {
    // Each output byte starts from a unique seed combining offset_basis, i, and epoch
    let h = (FNV_OFFSET ^ (i * 251) ^ (epoch & 0xffff) ^ ((epoch >>> 16) * 65537)) >>> 0;

    // Mix in key bytes
    for (let k = 0; k < keyLen; k++) {
      h = (Math.imul(h ^ ((serverKeyBytes[k] ?? 0) + i + k), FNV_PRIME)) >>> 0;
    }

    // Mix in message bytes (which includes the epoch string representation)
    for (let m = 0; m < msgLen; m++) {
      h = (Math.imul(h ^ ((msgBytes[m] ?? 0) + i + m), FNV_PRIME)) >>> 0;
    }

    // Extra finalisation avalanche
    h ^= h >>> 16;
    h = Math.imul(h, 0x45d9f3b) >>> 0;
    h ^= h >>> 16;

    output[i] = h & 0xff;
  }

  return Array.from(output)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, BLE_ID_HEX_LENGTH);
}

// ---------------------------------------------------------------------------
// Rotation guard
// ---------------------------------------------------------------------------

/**
 * Return whether a new BLE ID may be issued given the last-issued timestamp.
 *
 * AC-18: reject rotate requests within 14 minutes of the last issue.
 */
export function canRotate(lastIssuedAt: Date, nowMs: number = Date.now()): boolean {
  return nowMs - lastIssuedAt.getTime() >= MIN_REISSUE_GAP_MS;
}

// ---------------------------------------------------------------------------
// Crypto shimming
// ---------------------------------------------------------------------------

async function getCrypto(): Promise<Crypto> {
  // Node 19+ and browsers both expose globalThis.crypto
  if (typeof globalThis.crypto !== 'undefined') {
    return globalThis.crypto;
  }
  // Node 15–18 path
  const { webcrypto } = await import('node:crypto');
  return webcrypto as unknown as Crypto;
}
