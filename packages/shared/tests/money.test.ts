/**
 * money.test.ts — Unit and property-based tests for money.ts.
 *
 * Requirements: AC-10 (in-range commission), AC-11 (out-of-range commission)
 * Design: design.md § Commission pure functions, § Correctness properties
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  toPaise,
  calcCommission,
  calcPayout,
  PRICE_BANDS,
  OUT_OF_RANGE_FEE_PAISE,
  IN_RANGE_RATE_PCT,
  OUT_OF_RANGE_RATE_PCT,
  type Paise,
  type Trade,
} from '../src/money.js';

// ---------------------------------------------------------------------------
// Unit tests
// ---------------------------------------------------------------------------

describe('toPaise', () => {
  it('accepts integers', () => {
    expect(toPaise(0)).toBe(0);
    expect(toPaise(100)).toBe(100);
    expect(toPaise(30_000)).toBe(30_000);
  });

  it('throws on non-integer', () => {
    expect(() => toPaise(1.5)).toThrow();
    expect(() => toPaise(NaN)).toThrow();
  });
});

describe('calcCommission – unit', () => {
  it('in-range: 10% of 1000 paise = 100', () => {
    expect(calcCommission(toPaise(1000), false)).toBe(100);
  });

  it('out-of-range: 15% of 1000 paise = 150', () => {
    expect(calcCommission(toPaise(1000), true)).toBe(150);
  });

  it('rounds to nearest integer (1 paisa granularity)', () => {
    // 10% of 1 paise = 0.1 → rounds to 0
    expect(calcCommission(toPaise(1), false)).toBe(0);
    // 10% of 5 paise = 0.5 → rounds to 1 (Math.round rounds half up)
    expect(calcCommission(toPaise(5), false)).toBe(1);
    // 15% of 7 paise = 1.05 → rounds to 1
    expect(calcCommission(toPaise(7), true)).toBe(1);
  });

  it('price = 0: commission = 0', () => {
    expect(calcCommission(toPaise(0), false)).toBe(0);
    expect(calcCommission(toPaise(0), true)).toBe(0);
  });
});

describe('calcPayout – unit', () => {
  it('payout + commission === price (in-range)', () => {
    const price = toPaise(30_000);
    const commission = calcCommission(price, false);
    const payout = calcPayout(price, false);
    expect(payout + commission).toBe(price);
  });

  it('payout + commission === price (out-of-range)', () => {
    const price = toPaise(45_000);
    const commission = calcCommission(price, true);
    const payout = calcPayout(price, true);
    expect(payout + commission).toBe(price);
  });
});

describe('PRICE_BANDS', () => {
  const trades: Trade[] = ['plumber', 'electrician', 'carpenter'];

  it('every trade has a price band', () => {
    for (const trade of trades) {
      expect(PRICE_BANDS[trade]).toBeDefined();
    }
  });

  it('min <= max for every trade', () => {
    for (const trade of trades) {
      const band = PRICE_BANDS[trade];
      expect(band.minPaise).toBeLessThanOrEqual(band.maxPaise);
    }
  });

  it('all values are positive integers', () => {
    for (const trade of trades) {
      const band = PRICE_BANDS[trade];
      expect(Number.isInteger(band.minPaise)).toBe(true);
      expect(Number.isInteger(band.maxPaise)).toBe(true);
      expect(band.minPaise).toBeGreaterThan(0);
      expect(band.maxPaise).toBeGreaterThan(0);
    }
  });
});

describe('OUT_OF_RANGE_FEE_PAISE', () => {
  it('is a positive integer', () => {
    expect(Number.isInteger(OUT_OF_RANGE_FEE_PAISE)).toBe(true);
    expect(OUT_OF_RANGE_FEE_PAISE).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// Property-based tests  (fast-check)
// ---------------------------------------------------------------------------

/**
 * Arbitrary for valid price in paise.
 * Range 0 – 10,000,000 (0 to 1 lakh INR).
 */
const arbPaise = fc.integer({ min: 0, max: 10_000_000 }).map(toPaise);

// REQ: AC-10, AC-11 / Design: design.md § Correctness properties #1
describe('Property: commission ≥ 0 for all valid prices', () => {
  it('in-range', () => {
    fc.assert(
      fc.property(arbPaise, (price: Paise) => {
        return calcCommission(price, false) >= 0;
      }),
    );
  });

  it('out-of-range', () => {
    fc.assert(
      fc.property(arbPaise, (price: Paise) => {
        return calcCommission(price, true) >= 0;
      }),
    );
  });
});

// REQ: AC-10, AC-11 / Design: design.md § Correctness properties #2
describe('Property: payout + commission === price (no paise lost)', () => {
  it('in-range', () => {
    fc.assert(
      fc.property(arbPaise, (price: Paise) => {
        const commission = calcCommission(price, false);
        const payout = calcPayout(price, false);
        return payout + commission === price;
      }),
    );
  });

  it('out-of-range', () => {
    fc.property(arbPaise, (price: Paise) => {
      const commission = calcCommission(price, true);
      const payout = calcPayout(price, true);
      return payout + commission === price;
    });
    // Also run synchronously via assert
    fc.assert(
      fc.property(arbPaise, (price: Paise) => {
        return calcPayout(price, true) + calcCommission(price, true) === price;
      }),
    );
  });
});

// REQ: AC-11 / Design: design.md § Correctness properties #3
describe('Property: out-of-range commission >= in-range commission for same price', () => {
  it('holds for all prices', () => {
    fc.assert(
      fc.property(arbPaise, (price: Paise) => {
        return calcCommission(price, true) >= calcCommission(price, false);
      }),
    );
  });

  it('rate constants confirm: 15% >= 10%', () => {
    expect(OUT_OF_RANGE_RATE_PCT).toBeGreaterThanOrEqual(IN_RANGE_RATE_PCT);
  });
});

// REQ: AC-10, AC-11 / Design: design.md § Correctness properties #4
describe('Property: commission is always an integer', () => {
  it('in-range', () => {
    fc.assert(
      fc.property(arbPaise, (price: Paise) => {
        return Number.isInteger(calcCommission(price, false));
      }),
    );
  });

  it('out-of-range', () => {
    fc.assert(
      fc.property(arbPaise, (price: Paise) => {
        return Number.isInteger(calcCommission(price, true));
      }),
    );
  });
});

// REQ: AC-10 / Design: design.md § Correctness properties #5
describe('Property: for price = 0, commission = 0 (boundary)', () => {
  it('in-range', () => {
    expect(calcCommission(toPaise(0), false)).toBe(0);
  });

  it('out-of-range', () => {
    expect(calcCommission(toPaise(0), true)).toBe(0);
  });
});
