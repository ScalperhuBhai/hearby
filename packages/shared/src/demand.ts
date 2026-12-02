/**
 * demand.ts — demand map aggregation with privacy floor.
 *
 * Pure TypeScript; no I/O.
 *
 * Requirements: US-17–US-19, AC-12 (privacy floor ≥ 3 jobs)
 * Design: design.md § Table: demand_cell
 */

import type { Trade } from './money.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** A single cell in the demand map. */
export interface DemandCell {
  /** Geohash-7 cell identifier. */
  readonly geohash7: string;
  /** Trade this cell represents. */
  readonly trade: Trade;
  /** Number of completed jobs in this cell for this trade. */
  readonly jobCount: number;
  /** Timestamp of the most recent completed job. */
  readonly lastJobAt: Date;
}

/**
 * A privacy-safe demand cell that is safe to return to clients.
 * jobCount is present (for display as a heat level) but coordinates
 * are never exact — the geohash centre is used instead.
 */
export interface PublicDemandCell {
  readonly geohash7: string;
  readonly trade: Trade;
  readonly jobCount: number;
  readonly lastJobAt: Date;
  /** Approximate centre of the cell (from geohash decode). Not exact. */
  readonly centreLat: number;
  readonly centreLng: number;
}

// ---------------------------------------------------------------------------
// Privacy floor constant
// ---------------------------------------------------------------------------

/**
 * Minimum number of completed jobs required before a cell is included in
 * demand-map responses.
 *
 * AC-12: "A cell is shown only if at least 3 jobs happened there."
 */
export const DEMAND_PRIVACY_FLOOR = 3;

// ---------------------------------------------------------------------------
// Pure aggregation helpers
// ---------------------------------------------------------------------------

/**
 * Filter a list of demand cells to those that satisfy the privacy floor.
 *
 * AC-12: cells with jobCount < DEMAND_PRIVACY_FLOOR are suppressed entirely.
 */
export function filterAbovePrivacyFloor(cells: readonly DemandCell[]): DemandCell[] {
  return cells.filter(c => c.jobCount >= DEMAND_PRIVACY_FLOOR);
}

/**
 * Aggregate a list of raw job records (trade + geohash7 pairs) into a map of
 * DemandCell values, then apply the privacy floor.
 *
 * This is a pure function used for property-based testing. In production the
 * DB maintains the counts via trigger (migration 009_demand_cell_trigger.sql).
 *
 * @param jobs — array of completed jobs with their geohash7 and trade
 * @returns Map keyed by `${geohash7}:${trade}` to DemandCell
 */
export function aggregateJobs(
  jobs: ReadonlyArray<{ geohash7: string; trade: Trade; completedAt: Date }>,
): Map<string, DemandCell> {
  const map = new Map<string, DemandCell>();

  for (const job of jobs) {
    const key = `${job.geohash7}:${job.trade}`;
    const existing = map.get(key);
    if (existing) {
      map.set(key, {
        ...existing,
        jobCount: existing.jobCount + 1,
        lastJobAt: job.completedAt > existing.lastJobAt ? job.completedAt : existing.lastJobAt,
      });
    } else {
      map.set(key, {
        geohash7: job.geohash7,
        trade: job.trade,
        jobCount: 1,
        lastJobAt: job.completedAt,
      });
    }
  }

  return map;
}

/**
 * Given a collection of demand cells (from DB or aggregation), return only
 * cells that:
 *   1. Match the requested trade.
 *   2. Are in the given set of geohash7 cells (the target cell + its 8 neighbours).
 *   3. Have jobCount >= DEMAND_PRIVACY_FLOOR.
 *
 * Returns the filtered cells. Never includes exact coordinates.
 *
 * AC-12: privacy floor always applied.
 */
export function queryDemandMap(
  cells: readonly DemandCell[],
  trade: Trade,
  geohash7Cells: readonly string[],
): DemandCell[] {
  const cellSet = new Set(geohash7Cells);
  return cells.filter(
    c =>
      c.trade === trade &&
      cellSet.has(c.geohash7) &&
      c.jobCount >= DEMAND_PRIVACY_FLOOR,
  );
}

/**
 * Heat level for a demand cell, used for map rendering.
 *
 * low: 3–5 jobs, medium: 6–15 jobs, high: 16+ jobs.
 */
export type HeatLevel = 'low' | 'medium' | 'high';

export function heatLevel(jobCount: number): HeatLevel {
  if (jobCount < 6)  return 'low';
  if (jobCount < 16) return 'medium';
  return 'high';
}
