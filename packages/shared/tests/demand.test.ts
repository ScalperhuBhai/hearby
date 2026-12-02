/**
 * demand.test.ts — Unit and property-based tests for demand.ts.
 *
 * Requirements: US-17–US-19, AC-12 (privacy floor ≥ 3 jobs)
 * Design: design.md § Table: demand_cell
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  aggregateJobs,
  filterAbovePrivacyFloor,
  queryDemandMap,
  heatLevel,
  DEMAND_PRIVACY_FLOOR,
  type DemandCell,
} from '../src/demand.js';
import type { Trade } from '../src/money.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const NOW = new Date('2024-01-01T00:00:00Z');

function makeJobs(
  count: number,
  geohash7: string,
  trade: Trade,
): Array<{ geohash7: string; trade: Trade; completedAt: Date }> {
  return Array.from({ length: count }, (_, i) => ({
    geohash7,
    trade,
    completedAt: new Date(NOW.getTime() + i * 1000),
  }));
}

// ---------------------------------------------------------------------------
// Unit tests: aggregateJobs
// ---------------------------------------------------------------------------

describe('aggregateJobs', () => {
  it('counts correctly for a single cell/trade', () => {
    const jobs = makeJobs(5, 'ttnfv2j', 'plumber');
    const result = aggregateJobs(jobs);
    const cell = result.get('ttnfv2j:plumber');
    expect(cell).toBeDefined();
    expect(cell?.jobCount).toBe(5);
  });

  it('keeps separate counts per trade in the same cell', () => {
    const jobs = [
      ...makeJobs(3, 'ttnfv2j', 'plumber'),
      ...makeJobs(2, 'ttnfv2j', 'electrician'),
    ];
    const result = aggregateJobs(jobs);
    expect(result.get('ttnfv2j:plumber')?.jobCount).toBe(3);
    expect(result.get('ttnfv2j:electrician')?.jobCount).toBe(2);
  });

  it('keeps separate counts per cell for the same trade', () => {
    const jobs = [
      ...makeJobs(3, 'ttnfv2j', 'plumber'),
      ...makeJobs(4, 'ttnfv2k', 'plumber'),
    ];
    const result = aggregateJobs(jobs);
    expect(result.get('ttnfv2j:plumber')?.jobCount).toBe(3);
    expect(result.get('ttnfv2k:plumber')?.jobCount).toBe(4);
  });

  it('records lastJobAt as the most recent completedAt', () => {
    const jobs = makeJobs(3, 'ttnfv2j', 'plumber');
    const result = aggregateJobs(jobs);
    const cell = result.get('ttnfv2j:plumber');
    const latestTime = new Date(NOW.getTime() + 2 * 1000);
    expect(cell?.lastJobAt.getTime()).toBe(latestTime.getTime());
  });

  it('returns empty map for empty input', () => {
    expect(aggregateJobs([])).toHaveProperty('size', 0);
  });
});

// ---------------------------------------------------------------------------
// Unit tests: filterAbovePrivacyFloor
// ---------------------------------------------------------------------------

describe('filterAbovePrivacyFloor', () => {
  it('filters out cells below 3 jobs', () => {
    const cells: DemandCell[] = [
      { geohash7: 'aaaaaaa', trade: 'plumber',     jobCount: 1, lastJobAt: NOW },
      { geohash7: 'bbbbbbb', trade: 'plumber',     jobCount: 2, lastJobAt: NOW },
      { geohash7: 'ccccccc', trade: 'electrician', jobCount: 3, lastJobAt: NOW },
      { geohash7: 'ddddddd', trade: 'carpenter',   jobCount: 10, lastJobAt: NOW },
    ];
    const result = filterAbovePrivacyFloor(cells);
    expect(result).toHaveLength(2);
    expect(result.every(c => c.jobCount >= DEMAND_PRIVACY_FLOOR)).toBe(true);
  });

  it('returns empty for all cells below floor', () => {
    const cells: DemandCell[] = [
      { geohash7: 'aaaaaaa', trade: 'plumber', jobCount: 1, lastJobAt: NOW },
      { geohash7: 'bbbbbbb', trade: 'plumber', jobCount: 2, lastJobAt: NOW },
    ];
    expect(filterAbovePrivacyFloor(cells)).toHaveLength(0);
  });

  it('DEMAND_PRIVACY_FLOOR is 3', () => {
    expect(DEMAND_PRIVACY_FLOOR).toBe(3);
  });
});

// ---------------------------------------------------------------------------
// Unit tests: queryDemandMap
// ---------------------------------------------------------------------------

describe('queryDemandMap', () => {
  const cells: DemandCell[] = [
    { geohash7: 'aaaaaaa', trade: 'plumber',     jobCount: 5,  lastJobAt: NOW },
    { geohash7: 'bbbbbbb', trade: 'plumber',     jobCount: 2,  lastJobAt: NOW }, // below floor
    { geohash7: 'aaaaaaa', trade: 'electrician', jobCount: 4,  lastJobAt: NOW },
    { geohash7: 'ccccccc', trade: 'plumber',     jobCount: 10, lastJobAt: NOW }, // out of target area
  ];

  it('returns only cells in the specified geohash set', () => {
    const result = queryDemandMap(cells, 'plumber', ['aaaaaaa', 'bbbbbbb']);
    // bbbbbbb is below floor, ccccccc is out of area → only aaaaaaa:plumber
    expect(result).toHaveLength(1);
    expect(result[0]?.geohash7).toBe('aaaaaaa');
  });

  it('returns only cells matching the trade', () => {
    const result = queryDemandMap(cells, 'electrician', ['aaaaaaa', 'bbbbbbb', 'ccccccc']);
    expect(result).toHaveLength(1);
    expect(result[0]?.trade).toBe('electrician');
  });

  it('applies privacy floor', () => {
    const result = queryDemandMap(cells, 'plumber', ['bbbbbbb']);
    expect(result).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Unit tests: heatLevel
// ---------------------------------------------------------------------------

describe('heatLevel', () => {
  it('3–5 jobs → low', () => {
    expect(heatLevel(3)).toBe('low');
    expect(heatLevel(5)).toBe('low');
  });

  it('6–15 jobs → medium', () => {
    expect(heatLevel(6)).toBe('medium');
    expect(heatLevel(15)).toBe('medium');
  });

  it('16+ jobs → high', () => {
    expect(heatLevel(16)).toBe('high');
    expect(heatLevel(1000)).toBe('high');
  });
});

// ---------------------------------------------------------------------------
// Property-based tests  (fast-check)
// ---------------------------------------------------------------------------

const arbTrade = fc.constantFrom<Trade>('plumber', 'electrician', 'carpenter');
const arbGeohash7 = fc.stringOf(
  fc.constantFrom(...'0123456789bcdefghjkmnpqrstuvwxyz'.split('')),
  { minLength: 7, maxLength: 7 },
);
const arbJobCount = fc.integer({ min: 0, max: 1000 });

// REQ: AC-12 / Design: design.md § Correctness properties – Demand map
// Privacy floor always holds: no cell with jobCount < 3 ever appears.
describe('Property: demand privacy floor always holds', () => {
  it('filterAbovePrivacyFloor never returns a cell with jobCount < DEMAND_PRIVACY_FLOOR', () => {
    const arbCells = fc.array(
      fc.record({
        geohash7: arbGeohash7,
        trade: arbTrade,
        jobCount: arbJobCount,
        lastJobAt: fc.constant(NOW),
      }),
    );

    fc.assert(
      fc.property(arbCells, (cells) => {
        const filtered = filterAbovePrivacyFloor(cells);
        return filtered.every(c => c.jobCount >= DEMAND_PRIVACY_FLOOR);
      }),
    );
  });

  it('queryDemandMap never returns a cell below the floor', () => {
    const arbCells = fc.array(
      fc.record({
        geohash7: arbGeohash7,
        trade: arbTrade,
        jobCount: arbJobCount,
        lastJobAt: fc.constant(NOW),
      }),
    );

    fc.assert(
      fc.property(arbCells, arbTrade, fc.array(arbGeohash7, { minLength: 1 }), (cells, trade, geohash7Cells) => {
        const result = queryDemandMap(cells, trade, geohash7Cells);
        return result.every(c => c.jobCount >= DEMAND_PRIVACY_FLOOR);
      }),
    );
  });

  // REQ: AC-12
  it('a cell with exactly 2 jobs is never shown', () => {
    fc.assert(
      fc.property(arbGeohash7, arbTrade, (geohash7, trade) => {
        const cells: DemandCell[] = [{ geohash7, trade, jobCount: 2, lastJobAt: NOW }];
        return queryDemandMap(cells, trade, [geohash7]).length === 0;
      }),
    );
  });

  // REQ: AC-12
  it('a cell with exactly 3 jobs is shown', () => {
    fc.assert(
      fc.property(arbGeohash7, arbTrade, (geohash7, trade) => {
        const cells: DemandCell[] = [{ geohash7, trade, jobCount: 3, lastJobAt: NOW }];
        return queryDemandMap(cells, trade, [geohash7]).length === 1;
      }),
    );
  });
});

// REQ: AC-12
describe('Property: aggregateJobs then filter never reveals a cell with < 3 jobs', () => {
  it('holds for random job arrays', () => {
    const arbJobs = fc.array(
      fc.record({
        geohash7: arbGeohash7,
        trade: arbTrade,
        completedAt: fc.constant(NOW),
      }),
    );

    fc.assert(
      fc.property(arbJobs, (jobs) => {
        const aggregated = Array.from(aggregateJobs(jobs).values());
        const filtered = filterAbovePrivacyFloor(aggregated);
        return filtered.every(c => c.jobCount >= DEMAND_PRIVACY_FLOOR);
      }),
    );
  });
});
