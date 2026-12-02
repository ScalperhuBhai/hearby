/**
 * ids.test.ts — Unit and property-based tests for ids.ts.
 *
 * Requirements: US-24, AC-18
 * Design: design.md § Security notes, tech.md § "Nearby" mechanics
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  currentEpoch,
  deriveBleIdSync,
  canRotate,
  ROTATION_MS,
  MIN_REISSUE_GAP_MS,
} from '../src/ids.js';

// ---------------------------------------------------------------------------
// Unit tests: currentEpoch
// ---------------------------------------------------------------------------

describe('currentEpoch', () => {
  it('returns an integer', () => {
    expect(Number.isInteger(currentEpoch())).toBe(true);
  });

  it('advances after ROTATION_MS', () => {
    const t = Date.now();
    const e1 = currentEpoch(t);
    const e2 = currentEpoch(t + ROTATION_MS);
    expect(e2).toBe(e1 + 1);
  });

  it('stays the same within an epoch', () => {
    // Use an epoch-aligned time to avoid boundary edge cases
    const t = 1_000 * ROTATION_MS; // exactly on an epoch boundary
    const e1 = currentEpoch(t);
    const e2 = currentEpoch(t + ROTATION_MS - 1);
    expect(e2).toBe(e1);
  });

  it('ROTATION_MS is 15 minutes', () => {
    expect(ROTATION_MS).toBe(15 * 60 * 1000);
  });
});

// ---------------------------------------------------------------------------
// Unit tests: deriveBleIdSync
// ---------------------------------------------------------------------------

const TEST_KEY = new Uint8Array(32).fill(42);

describe('deriveBleIdSync', () => {
  it('returns a 32-character hex string', () => {
    const id = deriveBleIdSync(TEST_KEY, 'user-1', 100);
    expect(id).toHaveLength(32);
    expect(/^[0-9a-f]+$/.test(id)).toBe(true);
  });

  it('is deterministic: same inputs → same output', () => {
    const a = deriveBleIdSync(TEST_KEY, 'user-1', 100);
    const b = deriveBleIdSync(TEST_KEY, 'user-1', 100);
    expect(a).toBe(b);
  });

  it('differs across epochs for the same user (AC-18)', () => {
    const id1 = deriveBleIdSync(TEST_KEY, 'user-1', 100);
    const id2 = deriveBleIdSync(TEST_KEY, 'user-1', 101);
    expect(id1).not.toBe(id2);
  });

  it('differs across users in the same epoch', () => {
    const id1 = deriveBleIdSync(TEST_KEY, 'user-1', 100);
    const id2 = deriveBleIdSync(TEST_KEY, 'user-2', 100);
    expect(id1).not.toBe(id2);
  });

  it('differs with a different server key', () => {
    const keyA = new Uint8Array(32).fill(1);
    const keyB = new Uint8Array(32).fill(2);
    const idA = deriveBleIdSync(keyA, 'user-1', 100);
    const idB = deriveBleIdSync(keyB, 'user-1', 100);
    expect(idA).not.toBe(idB);
  });
});

// ---------------------------------------------------------------------------
// Unit tests: canRotate
// ---------------------------------------------------------------------------

describe('canRotate', () => {
  it('returns false if less than 14 min have elapsed', () => {
    const lastIssued = new Date(1_000_000);
    const now = lastIssued.getTime() + MIN_REISSUE_GAP_MS - 1;
    expect(canRotate(lastIssued, now)).toBe(false);
  });

  it('returns true if exactly 14 min have elapsed', () => {
    const lastIssued = new Date(1_000_000);
    const now = lastIssued.getTime() + MIN_REISSUE_GAP_MS;
    expect(canRotate(lastIssued, now)).toBe(true);
  });

  it('returns true if more than 14 min have elapsed', () => {
    const lastIssued = new Date(1_000_000);
    const now = lastIssued.getTime() + MIN_REISSUE_GAP_MS + 60_000;
    expect(canRotate(lastIssued, now)).toBe(true);
  });

  it('MIN_REISSUE_GAP_MS is 14 minutes', () => {
    expect(MIN_REISSUE_GAP_MS).toBe(14 * 60 * 1000);
  });
});

// ---------------------------------------------------------------------------
// Property-based tests  (fast-check)
// ---------------------------------------------------------------------------

const arbUserId = fc.uuid();
const arbEpoch  = fc.integer({ min: 0, max: 1_000_000 });
const arbKey    = fc.uint8Array({ minLength: 32, maxLength: 32 });

// REQ: AC-18 / Design: tech.md § "Nearby" mechanics
// IDs differ across epochs for the same user.
describe('Property: IDs differ across epochs (AC-18)', () => {
  it('different epochs always produce different IDs for the same user', () => {
    fc.assert(
      fc.property(arbKey, arbUserId, arbEpoch, fc.integer({ min: 1, max: 100 }), (key, userId, epoch, delta) => {
        const id1 = deriveBleIdSync(key, userId, epoch);
        const id2 = deriveBleIdSync(key, userId, epoch + delta);
        return id1 !== id2;
      }),
    );
  });
});

// REQ: AC-18
// Different users in the same epoch get different IDs.
describe('Property: IDs differ across users in the same epoch', () => {
  it('different user IDs produce different BLE IDs', () => {
    fc.assert(
      fc.property(arbKey, arbUserId, arbUserId, arbEpoch, (key, userId1, userId2, epoch) => {
        // Skip if by chance fast-check generated the same UUID (vanishingly rare)
        if (userId1 === userId2) return true;
        const id1 = deriveBleIdSync(key, userId1, epoch);
        const id2 = deriveBleIdSync(key, userId2, epoch);
        return id1 !== id2;
      }),
    );
  });
});

// REQ: AC-18
// IDs are deterministic (same inputs always produce the same ID).
describe('Property: IDs are deterministic', () => {
  it('same inputs always produce the same BLE ID', () => {
    fc.assert(
      fc.property(arbKey, arbUserId, arbEpoch, (key, userId, epoch) => {
        return deriveBleIdSync(key, userId, epoch) === deriveBleIdSync(key, userId, epoch);
      }),
    );
  });
});

// REQ: AC-18
// IDs are always 32-char hex strings.
describe('Property: IDs are always 32-char hex strings', () => {
  it('holds for all inputs', () => {
    fc.assert(
      fc.property(arbKey, arbUserId, arbEpoch, (key, userId, epoch) => {
        const id = deriveBleIdSync(key, userId, epoch);
        return id.length === 32 && /^[0-9a-f]+$/.test(id);
      }),
    );
  });
});

// REQ: AC-18 — collision resistance (probabilistic)
// In a window of 100 users × 2 epochs, expect at most 1 collision.
describe('Property: IDs rarely collide across a cohort of users', () => {
  it('no two (userId, epoch) pairs produce the same ID in a small cohort', () => {
    fc.assert(
      fc.property(arbKey, (key) => {
        const ids = new Set<string>();
        let collisions = 0;
        for (let epoch = 0; epoch < 2; epoch++) {
          for (let u = 0; u < 50; u++) {
            const id = deriveBleIdSync(key, `user-${u}`, epoch);
            if (ids.has(id)) collisions++;
            ids.add(id);
          }
        }
        return collisions === 0;
      }),
      { numRuns: 20 },
    );
  });
});

// REQ: AC-18 — canRotate
describe('Property: canRotate is true iff elapsed >= MIN_REISSUE_GAP_MS', () => {
  it('holds for random timestamps', () => {
    const arbMs = fc.integer({ min: 0, max: 1_000_000_000 });
    fc.assert(
      fc.property(arbMs, arbMs, (issuedMs, nowMs) => {
        const lastIssued = new Date(issuedMs);
        const elapsed = nowMs - issuedMs;
        return canRotate(lastIssued, nowMs) === (elapsed >= MIN_REISSUE_GAP_MS);
      }),
    );
  });
});
