/**
 * booking.ts — Booking state machine and offer-wave logic.
 *
 * Pure TypeScript; no I/O.
 *
 * Requirements: US-09–US-13, AC-05–AC-09
 * Design: design.md § Booking state machine
 */

// ---------------------------------------------------------------------------
// State and event types
// ---------------------------------------------------------------------------

/**
 * All possible states of a booking, in lifecycle order.
 *
 * posted     — job published, waiting for offers to be sent
 * offered    — at least one offer has been sent to a worker
 * accepted   — a worker accepted; booking confirmed
 * on_the_way — worker is en route
 * arrived    — worker is at the job site
 * done       — work completed; waiting for resident rating
 * rated      — resident submitted rating; terminal success state
 * cancelled  — either party cancelled before on_the_way; terminal
 * expired    — 10 min elapsed with no accept; terminal
 */
export type BookingState =
  | 'posted'
  | 'offered'
  | 'accepted'
  | 'on_the_way'
  | 'arrived'
  | 'done'
  | 'rated'
  | 'cancelled'
  | 'expired';

/** Events that drive state transitions. */
export type BookingEvent =
  | 'OFFER_SENT'      // system: first offer dispatched
  | 'WORKER_ACCEPTED' // worker: tap Accept
  | 'ON_THE_WAY'      // worker: tap On my way
  | 'ARRIVED'         // worker: tap Arrived
  | 'DONE'            // worker: tap Done
  | 'RATED'           // resident: submit rating
  | 'CANCEL'          // resident or worker: cancel
  | 'EXPIRE';         // system: 10-min timeout with no accept

/** Who is performing the event. */
export type Actor = 'system' | 'worker' | 'resident';

// ---------------------------------------------------------------------------
// Transition table
// ---------------------------------------------------------------------------

/** Worker-driven forward transitions (excluding cancel and system events). */
const WORKER_TRANSITIONS: Readonly<Partial<Record<BookingState, BookingState>>> = {
  accepted:   'on_the_way',
  on_the_way: 'arrived',
  arrived:    'done',
};

/** States from which a booking can be cancelled (by either party). */
const CANCELLABLE_STATES = new Set<BookingState>(['posted', 'offered', 'accepted']);

/** Terminal states — no further transitions possible. */
const TERMINAL_STATES = new Set<BookingState>(['rated', 'cancelled', 'expired']);

// ---------------------------------------------------------------------------
// Pure transition functions (design.md § Booking state machine)
// ---------------------------------------------------------------------------

/**
 * Return the next state after a worker advances the booking, or null if the
 * transition is not allowed from the current state.
 *
 * Valid path: accepted → on_the_way → arrived → done
 */
export function canWorkerTransition(from: BookingState): BookingState | null {
  return WORKER_TRANSITIONS[from] ?? null;
}

/**
 * Return whether a booking in `state` can be cancelled by either party.
 *
 * AC-08: cancellation allowed in posted | offered | accepted only.
 */
export function canCancel(state: BookingState): boolean {
  return CANCELLABLE_STATES.has(state);
}

/**
 * Pure state-machine transition function.
 *
 * Returns the next BookingState, or throws a descriptive error if the
 * (state, event, actor) combination is not permitted.
 *
 * Rules:
 * - Only the system may send OFFER_SENT, EXPIRE.
 * - Only a worker may send WORKER_ACCEPTED, ON_THE_WAY, ARRIVED, DONE.
 * - Only a resident may send RATED.
 * - Either party may send CANCEL (checked via canCancel).
 * - No transition from a terminal state is ever allowed.
 *
 * @throws Error with a descriptive message on any illegal move.
 */
export function transition(
  state: BookingState,
  event: BookingEvent,
  actor: Actor,
): BookingState {
  // Terminal states block everything.
  if (TERMINAL_STATES.has(state) && event !== 'CANCEL') {
    throw new Error(
      `Illegal transition: state '${state}' is terminal; event '${event}' rejected`,
    );
  }

  switch (event) {
    case 'OFFER_SENT': {
      if (actor !== 'system') throw new Error(`OFFER_SENT requires actor 'system', got '${actor}'`);
      if (state !== 'posted') throw new Error(`OFFER_SENT only valid from 'posted', got '${state}'`);
      return 'offered';
    }

    case 'WORKER_ACCEPTED': {
      if (actor !== 'worker') throw new Error(`WORKER_ACCEPTED requires actor 'worker', got '${actor}'`);
      if (state !== 'offered') throw new Error(`WORKER_ACCEPTED only valid from 'offered', got '${state}'`);
      return 'accepted';
    }

    case 'ON_THE_WAY': {
      if (actor !== 'worker') throw new Error(`ON_THE_WAY requires actor 'worker', got '${actor}'`);
      if (state !== 'accepted') throw new Error(`ON_THE_WAY only valid from 'accepted', got '${state}'`);
      return 'on_the_way';
    }

    case 'ARRIVED': {
      if (actor !== 'worker') throw new Error(`ARRIVED requires actor 'worker', got '${actor}'`);
      if (state !== 'on_the_way') throw new Error(`ARRIVED only valid from 'on_the_way', got '${state}'`);
      return 'arrived';
    }

    case 'DONE': {
      if (actor !== 'worker') throw new Error(`DONE requires actor 'worker', got '${actor}'`);
      if (state !== 'arrived') throw new Error(`DONE only valid from 'arrived', got '${state}'`);
      return 'done';
    }

    case 'RATED': {
      if (actor !== 'resident') throw new Error(`RATED requires actor 'resident', got '${actor}'`);
      if (state !== 'done') throw new Error(`RATED only valid from 'done', got '${state}'`);
      return 'rated';
    }

    case 'CANCEL': {
      if (!canCancel(state)) {
        throw new Error(
          `CANCEL not allowed from state '${state}'; only posted|offered|accepted are cancellable`,
        );
      }
      return 'cancelled';
    }

    case 'EXPIRE': {
      if (actor !== 'system') throw new Error(`EXPIRE requires actor 'system', got '${actor}'`);
      if (state !== 'posted' && state !== 'offered') {
        throw new Error(`EXPIRE only valid from 'posted' or 'offered', got '${state}'`);
      }
      return 'expired';
    }
  }
}

// ---------------------------------------------------------------------------
// Offer wave constants (AC-04)
// ---------------------------------------------------------------------------

/** Radius of the first offer wave in metres. */
export const WAVE_1_RADIUS_M = 50;

/** Radius of the second offer wave in metres. */
export const WAVE_2_RADIUS_M = 150;

/** Delay before second wave (ms). AC-04: 2 minutes. */
export const WAVE_2_DELAY_MS = 2 * 60 * 1000;

/** Total offer expiry timeout (ms). AC-09: 10 minutes. */
export const OFFER_EXPIRY_MS = 10 * 60 * 1000;

/**
 * Determine which offer wave a worker at `distanceMetres` from the job
 * belongs to.
 *
 * Returns 1 for ≤ 50 m (first wave), 2 for 50–150 m (second wave),
 * null if beyond wave-2 radius.
 */
export function offerWave(distanceMetres: number): 1 | 2 | null {
  if (distanceMetres <= WAVE_1_RADIUS_M) return 1;
  if (distanceMetres <= WAVE_2_RADIUS_M) return 2;
  return null;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * True if the state is terminal (no further transitions possible).
 * Note: `done` is NOT terminal — the resident can still submit a rating.
 */
export function isTerminal(state: BookingState): boolean {
  return TERMINAL_STATES.has(state);
}

/** Ordered list of all booking states for display / iteration. */
export const ALL_BOOKING_STATES: readonly BookingState[] = [
  'posted', 'offered', 'accepted', 'on_the_way', 'arrived', 'done', 'rated', 'cancelled', 'expired',
];
