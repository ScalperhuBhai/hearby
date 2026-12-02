/**
 * money.ts — integer-paise money types and commission/payout rules.
 *
 * All monetary values are integer paise (1 INR = 100 paise).
 * No floats. No copies of this logic elsewhere in the repo.
 *
 * Requirements: AC-10 (in-range commission), AC-11 (out-of-range commission)
 */

// ---------------------------------------------------------------------------
// Branded type: prevents accidentally passing a plain number as Paise.
// ---------------------------------------------------------------------------

declare const __paise__: unique symbol;
/** Integer paise. 1 INR = 100 paise. Never a float. */
export type Paise = number & { readonly [__paise__]: true };

/** Cast a known-integer number to Paise. Throws in development if non-integer. */
export function toPaise(n: number): Paise {
  if (!Number.isInteger(n)) {
    throw new RangeError(`toPaise: expected an integer, got ${n}`);
  }
  return n as Paise;
}

// ---------------------------------------------------------------------------
// Trade definitions with price bands.
// ---------------------------------------------------------------------------

export type Trade = 'plumber' | 'electrician' | 'carpenter';

/** Price bands per trade (inclusive, in integer paise). */
export interface PriceBand {
  readonly trade: Trade;
  /** Minimum price for a standard call-out, in paise. */
  readonly minPaise: Paise;
  /** Maximum price for a standard call-out, in paise. */
  readonly maxPaise: Paise;
}

/**
 * Reference price bands. These are display-only estimates shown before a job
 * is posted. Actual price is set at booking time.
 *
 * Values: plumber 300–800 INR, electrician 250–700 INR, carpenter 200–600 INR.
 */
export const PRICE_BANDS: Record<Trade, PriceBand> = {
  plumber: {
    trade: 'plumber',
    minPaise: toPaise(30_000),
    maxPaise: toPaise(80_000),
  },
  electrician: {
    trade: 'electrician',
    minPaise: toPaise(25_000),
    maxPaise: toPaise(70_000),
  },
  carpenter: {
    trade: 'carpenter',
    minPaise: toPaise(20_000),
    maxPaise: toPaise(60_000),
  },
};

/** Return the price band for a trade. */
export function priceBandForTrade(trade: Trade): PriceBand {
  return PRICE_BANDS[trade];
}

// ---------------------------------------------------------------------------
// Commission rates.
// ---------------------------------------------------------------------------

/** Commission rate for a worker who was ≤ 50 m from the job. AC-10 */
export const IN_RANGE_RATE_PCT = 10 as const;

/** Commission rate for a demand-map / out-of-range booking. AC-11 */
export const OUT_OF_RANGE_RATE_PCT = 15 as const;

// ---------------------------------------------------------------------------
// Core pure functions.
// ---------------------------------------------------------------------------

/**
 * Calculate platform commission for a booking.
 *
 * commission = ROUND(price × rate / 100)  (integer paise, never fractional)
 *
 * AC-10: in-range rate = 10%
 * AC-11: out-of-range rate = 15%
 */
export function calcCommission(
  pricePaise: Paise,
  isOutOfRange: boolean,
): Paise {
  const rate = isOutOfRange ? OUT_OF_RANGE_RATE_PCT : IN_RANGE_RATE_PCT;
  return toPaise(Math.round((pricePaise * rate) / 100));
}

/**
 * Calculate worker payout for a booking.
 *
 * payout = price - commission
 *
 * Invariant: payout + calcCommission(price, isOutOfRange) === price  (AC-10, AC-11)
 */
export function calcPayout(pricePaise: Paise, isOutOfRange: boolean): Paise {
  return toPaise(pricePaise - calcCommission(pricePaise, isOutOfRange));
}

/**
 * Out-of-range resident fee — an extra flat charge added when booking via
 * the demand map (covers the extended coordination cost).
 *
 * 50 INR = 5 000 paise.
 */
export const OUT_OF_RANGE_FEE_PAISE: Paise = toPaise(5_000);
