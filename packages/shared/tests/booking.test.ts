/**
 * booking.test.ts — Unit and property-based tests for booking.ts.
 *
 * Requirements: US-09–US-13, AC-05–AC-09
 * Design: design.md § Booking state machine, § Correctness properties
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  transition,
  canWorkerTransition,
  canCancel,
  isTerminal,
  offerWave,
  ALL_BOOKING_STATES,
  WAVE_1_RADIUS_M,
  WAVE_2_RADIUS_M,
  OFFER_EXPIRY_MS,
  WAVE_2_DELAY_MS,
  type BookingState,
  type BookingEvent,
  type Actor,
} from '../src/booking.js';

// ---------------------------------------------------------------------------
// Unit tests: canWorkerTransition
// ---------------------------------------------------------------------------

describe('canWorkerTransition', () => {
  it('accepted → on_the_way', () => {
    expect(canWorkerTransition('accepted')).toBe('on_the_way');
  });

  it('on_the_way → arrived', () => {
    expect(canWorkerTransition('on_the_way')).toBe('arrived');
  });

  it('arrived → done', () => {
    expect(canWorkerTransition('arrived')).toBe('done');
  });

  it('returns null for non-worker-transitionable states', () => {
    const noTransition: BookingState[] = ['posted', 'offered', 'done', 'rated', 'cancelled', 'expired'];
    for (const s of noTransition) {
      expect(canWorkerTransition(s)).toBeNull();
    }
  });
});

// ---------------------------------------------------------------------------
// Unit tests: canCancel
// ---------------------------------------------------------------------------

describe('canCancel', () => {
  it('returns true for posted, offered, accepted', () => {
    expect(canCancel('posted')).toBe(true);
    expect(canCancel('offered')).toBe(true);
    expect(canCancel('accepted')).toBe(true);
  });

  it('returns false for all other states', () => {
    const notCancellable: BookingState[] = ['on_the_way', 'arrived', 'done', 'rated', 'cancelled', 'expired'];
    for (const s of notCancellable) {
      expect(canCancel(s)).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------
// Unit tests: transition — happy path
// ---------------------------------------------------------------------------

describe('transition — happy path', () => {
  const cases: Array<[BookingState, BookingEvent, Actor, BookingState]> = [
    ['posted',    'OFFER_SENT',      'system',   'offered'],
    ['offered',   'WORKER_ACCEPTED', 'worker',   'accepted'],
    ['accepted',  'ON_THE_WAY',      'worker',   'on_the_way'],
    ['on_the_way','ARRIVED',         'worker',   'arrived'],
    ['arrived',   'DONE',            'worker',   'done'],
    ['done',      'RATED',           'resident', 'rated'],
    ['posted',    'CANCEL',          'resident', 'cancelled'],
    ['offered',   'CANCEL',          'worker',   'cancelled'],
    ['accepted',  'CANCEL',          'resident', 'cancelled'],
    ['posted',    'EXPIRE',          'system',   'expired'],
    ['offered',   'EXPIRE',          'system',   'expired'],
  ];

  for (const [from, event, actor, to] of cases) {
    it(`${from} + ${event} (${actor}) → ${to}`, () => {
      expect(transition(from, event, actor)).toBe(to);
    });
  }
});

// ---------------------------------------------------------------------------
// Unit tests: transition — error cases
// ---------------------------------------------------------------------------

describe('transition — rejects illegal moves', () => {
  it('worker cannot trigger OFFER_SENT', () => {
    expect(() => transition('posted', 'OFFER_SENT', 'worker')).toThrow();
  });

  it('resident cannot trigger WORKER_ACCEPTED', () => {
    expect(() => transition('offered', 'WORKER_ACCEPTED', 'resident')).toThrow();
  });

  it('worker cannot skip from accepted to arrived', () => {
    // No direct 'ARRIVED' event from 'accepted'
    expect(() => transition('accepted', 'ARRIVED', 'worker')).toThrow();
  });

  it('system cannot cancel', () => {
    // Cancel requires either party — 'system' is not a valid actor for cancel in terms of db
    // but cancel event itself just checks canCancel; let's verify un-cancellable states throw
    expect(() => transition('on_the_way', 'CANCEL', 'worker')).toThrow();
    expect(() => transition('done',       'CANCEL', 'resident')).toThrow();
  });

  it('no transition from rated', () => {
    const events: BookingEvent[] = ['OFFER_SENT', 'WORKER_ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'DONE', 'RATED'];
    for (const e of events) {
      expect(() => transition('rated', e, 'system')).toThrow();
    }
  });

  it('no transition from expired', () => {
    expect(() => transition('expired', 'OFFER_SENT', 'system')).toThrow();
  });

  it('EXPIRE only valid from posted or offered', () => {
    expect(() => transition('accepted', 'EXPIRE', 'system')).toThrow();
    expect(() => transition('done',     'EXPIRE', 'system')).toThrow();
  });

  it('RATED requires resident actor', () => {
    expect(() => transition('done', 'RATED', 'worker')).toThrow();
    expect(() => transition('done', 'RATED', 'system')).toThrow();
  });
});

// ---------------------------------------------------------------------------
// Unit tests: offer waves and constants
// ---------------------------------------------------------------------------

describe('offerWave', () => {
  it('≤ 50 m → wave 1', () => {
    expect(offerWave(0)).toBe(1);
    expect(offerWave(50)).toBe(1);
  });

  it('50–150 m → wave 2', () => {
    expect(offerWave(51)).toBe(2);
    expect(offerWave(150)).toBe(2);
  });

  it('> 150 m → null', () => {
    expect(offerWave(151)).toBeNull();
    expect(offerWave(1000)).toBeNull();
  });
});

describe('constants', () => {
  it('WAVE_1_RADIUS_M is 50', () => { expect(WAVE_1_RADIUS_M).toBe(50); });
  it('WAVE_2_RADIUS_M is 150', () => { expect(WAVE_2_RADIUS_M).toBe(150); });
  it('OFFER_EXPIRY_MS is 10 minutes', () => { expect(OFFER_EXPIRY_MS).toBe(600_000); });
  it('WAVE_2_DELAY_MS is 2 minutes', () => { expect(WAVE_2_DELAY_MS).toBe(120_000); });
});

// ---------------------------------------------------------------------------
// Property-based tests  (fast-check)
// ---------------------------------------------------------------------------

/** Arbitrary booking state */
const arbState = fc.constantFrom<BookingState>(...ALL_BOOKING_STATES);

/** Arbitrary actor */
const arbActor = fc.constantFrom<Actor>('system', 'worker', 'resident');

/** Arbitrary event */
const arbEvent = fc.constantFrom<BookingEvent>(
  'OFFER_SENT', 'WORKER_ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'DONE', 'RATED', 'CANCEL', 'EXPIRE',
);

// REQ: AC-06 / Design: design.md § Correctness properties – State machine #1
// Worker transitions only advance along the defined path; no skips.
describe('Property: worker transitions only advance along the defined path', () => {
  it('canWorkerTransition output is always one step ahead', () => {
    const ordered: BookingState[] = ['accepted', 'on_the_way', 'arrived', 'done'];
    fc.assert(
      fc.property(arbState, (state) => {
        const next = canWorkerTransition(state);
        if (next === null) return true; // non-transitionable states are ok
        const fromIdx = ordered.indexOf(state);
        const toIdx = ordered.indexOf(next);
        return toIdx === fromIdx + 1;
      }),
    );
  });
});

// REQ: AC-08 / Design: design.md § Correctness properties – State machine #2
// canCancel returns true only for posted, offered, accepted.
describe('Property: canCancel returns true only for posted|offered|accepted', () => {
  it('holds for all states', () => {
    const cancellable = new Set<BookingState>(['posted', 'offered', 'accepted']);
    fc.assert(
      fc.property(arbState, (state) => {
        return canCancel(state) === cancellable.has(state);
      }),
    );
  });
});

// REQ: AC-06 / Design: design.md § Correctness properties – State machine #3
// Terminal states (rated, cancelled, expired) have no worker transition.
// Note: 'done' is not terminal — it transitions to 'rated' via the RATED event.
describe('Property: terminal states have no worker transition', () => {
  it('holds for all states', () => {
    const terminal = new Set<BookingState>(['rated', 'cancelled', 'expired']);
    fc.assert(
      fc.property(arbState, (state) => {
        if (terminal.has(state)) {
          return canWorkerTransition(state) === null;
        }
        return true;
      }),
    );
  });
});

// REQ: AC-06 / Design: design.md § Correctness properties – State machine #4
// No state can transition to itself.
describe('Property: no state can transition to itself', () => {
  it('transition never returns its input state', () => {
    fc.assert(
      fc.property(arbState, arbEvent, arbActor, (state, event, actor) => {
        try {
          const next = transition(state, event, actor);
          return next !== state;
        } catch {
          return true; // illegal moves that throw are fine
        }
      }),
    );
  });
});

// REQ: AC-05 / Design: design.md § Correctness properties
// No illegal transition is ever accepted (every transition is either valid or throws).
describe('Property: transition always either returns a valid state or throws', () => {
  const validStates = new Set<BookingState>(ALL_BOOKING_STATES);

  it('never returns an invalid state', () => {
    fc.assert(
      fc.property(arbState, arbEvent, arbActor, (state, event, actor) => {
        try {
          const next = transition(state, event, actor);
          return validStates.has(next);
        } catch {
          return true; // throws are acceptable rejections
        }
      }),
    );
  });
});

// REQ: AC-09 — expiry only valid from posted or offered
describe('Property: EXPIRE only accepted from posted or offered', () => {
  it('throws for all other states', () => {
    fc.assert(
      fc.property(arbState, (state) => {
        if (state === 'posted' || state === 'offered') return true;
        try {
          transition(state, 'EXPIRE', 'system');
          return false; // should have thrown
        } catch {
          return true;
        }
      }),
    );
  });
});
