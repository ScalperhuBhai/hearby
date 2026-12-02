/**
 * geo.test.ts — Unit and property-based tests for geo.ts.
 *
 * Requirements: AC-16 (distance bands never exact metres)
 * Design: design.md § Geohash helpers, § Correctness properties
 */

import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  encode,
  decode,
  neighbours,
  distanceM,
  toDistanceBand,
  roundToCell,
  geohashForLocation,
  coveringCells,
  type DistanceBand,
} from '../src/geo.js';

// ---------------------------------------------------------------------------
// Arbitraries
// ---------------------------------------------------------------------------

/** Valid latitude in [-90, 90] */
const arbLat = fc.double({ min: -89.9, max: 89.9, noNaN: true });
/** Valid longitude in [-180, 180] */
const arbLng = fc.double({ min: -179.9, max: 179.9, noNaN: true });
/** Precision 1–7 */
const arbPrecision = fc.integer({ min: 1, max: 7 });

// ---------------------------------------------------------------------------
// encode / decode unit tests
// ---------------------------------------------------------------------------

describe('encode', () => {
  it('returns a string of the requested precision', () => {
    expect(encode(28.6139, 77.2090, 7)).toHaveLength(7);
    expect(encode(28.6139, 77.2090, 5)).toHaveLength(5);
    expect(encode(0, 0, 7)).toHaveLength(7);
  });

  it('only uses base-32 characters', () => {
    const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';
    const hash = encode(28.6139, 77.2090, 7);
    for (const ch of hash) {
      expect(BASE32).toContain(ch);
    }
  });

  it('throws for out-of-range lat', () => {
    expect(() => encode(91, 0, 7)).toThrow();
    expect(() => encode(-91, 0, 7)).toThrow();
  });

  it('throws for out-of-range lng', () => {
    expect(() => encode(0, 181, 7)).toThrow();
    expect(() => encode(0, -181, 7)).toThrow();
  });
});

describe('decode', () => {
  it('round-trips encode → decode within cell precision', () => {
    const lat = 28.6139, lng = 77.2090;
    const hash = encode(lat, lng, 7);
    const { lat: dLat, lng: dLng } = decode(hash);
    // geohash-7 precision is ~150 m, so error < 0.002 degrees
    expect(Math.abs(dLat - lat)).toBeLessThan(0.002);
    expect(Math.abs(dLng - lng)).toBeLessThan(0.002);
  });
});

// ---------------------------------------------------------------------------
// neighbours unit tests
// ---------------------------------------------------------------------------

describe('neighbours', () => {
  it('returns exactly 8 neighbours', () => {
    const result = neighbours('ttnfv2j');
    expect(result).toHaveLength(8);
  });

  it('none of the neighbours equals the input hash', () => {
    const hash = 'ttnfv2j';
    const result = neighbours(hash);
    for (const n of result) {
      expect(n).not.toBe(hash);
    }
  });

  it('all neighbours are distinct', () => {
    const result = neighbours('ttnfv2j');
    expect(new Set(result).size).toBe(8);
  });

  it('all neighbours have the same length as input', () => {
    const hash = 'ttnfv2j';
    const result = neighbours(hash);
    for (const n of result) {
      expect(n).toHaveLength(hash.length);
    }
  });
});

// ---------------------------------------------------------------------------
// distanceM unit tests
// ---------------------------------------------------------------------------

describe('distanceM', () => {
  it('distance from a point to itself is 0', () => {
    expect(distanceM({ lat: 28.6139, lng: 77.2090 }, { lat: 28.6139, lng: 77.2090 })).toBe(0);
  });

  it('Delhi to Mumbai is roughly 1150 km', () => {
    const delhi = { lat: 28.6139, lng: 77.2090 };
    const mumbai = { lat: 19.0760, lng: 72.8777 };
    const d = distanceM(delhi, mumbai);
    expect(d).toBeGreaterThan(1_100_000);
    expect(d).toBeLessThan(1_200_000);
  });

  it('two points 50 m apart return ~50 m', () => {
    // ~50 m north at 28° latitude
    const a = { lat: 28.0000, lng: 77.0000 };
    const b = { lat: 28.0004497, lng: 77.0000 };  // ~50 m north
    const d = distanceM(a, b);
    expect(d).toBeGreaterThan(40);
    expect(d).toBeLessThan(60);
  });
});

// ---------------------------------------------------------------------------
// toDistanceBand unit tests
// ---------------------------------------------------------------------------

describe('toDistanceBand', () => {
  const cases: Array<[number, DistanceBand]> = [
    [0,   '<10 m'],
    [9,   '<10 m'],
    [10,  '~20 m'],
    [19,  '~20 m'],
    [20,  '~40 m'],
    [39,  '~40 m'],
    [40,  '~80 m'],
    [79,  '~80 m'],
    [80,  '~150 m'],
    [149, '~150 m'],
    [150, 'farther'],
    [999, 'farther'],
  ];

  for (const [metres, expected] of cases) {
    it(`${metres} m → '${expected}'`, () => {
      expect(toDistanceBand(metres)).toBe(expected);
    });
  }
});

// ---------------------------------------------------------------------------
// roundToCell / geohashForLocation
// ---------------------------------------------------------------------------

describe('roundToCell', () => {
  it('returns a point at the centre of the geohash-7 cell', () => {
    const lat = 28.6139, lng = 77.2090;
    const cell = roundToCell(lat, lng);
    const hash = encode(lat, lng, 7);
    const expected = decode(hash);
    expect(cell.lat).toBeCloseTo(expected.lat, 10);
    expect(cell.lng).toBeCloseTo(expected.lng, 10);
  });

  it('two points in the same cell map to the same rounded location', () => {
    const hash = encode(28.6139, 77.2090, 7);
    const { lat: cLat, lng: cLng } = decode(hash);
    const a = roundToCell(cLat + 0.00001, cLng + 0.00001);
    const b = roundToCell(cLat - 0.00001, cLng - 0.00001);
    expect(a.lat).toBeCloseTo(b.lat, 8);
    expect(a.lng).toBeCloseTo(b.lng, 8);
  });
});

describe('coveringCells', () => {
  it('returns 9 cells (1 + 8 neighbours)', () => {
    const cells = coveringCells(28.6139, 77.2090);
    expect(cells).toHaveLength(9);
  });

  it('first cell is the geohash of the input location', () => {
    const cells = coveringCells(28.6139, 77.2090);
    expect(cells[0]).toBe(geohashForLocation(28.6139, 77.2090));
  });
});

// ---------------------------------------------------------------------------
// Property-based tests  (fast-check)
// ---------------------------------------------------------------------------

// REQ: AC-16 / Design: design.md § Correctness properties – Geohash #1
describe('Property: neighbours(h) returns exactly 8 distinct hashes', () => {
  it('holds for random geohash-7 inputs', () => {
    fc.assert(
      fc.property(arbLat, arbLng, (lat, lng) => {
        const h = encode(lat, lng, 7);
        const ns = neighbours(h);
        return ns.length === 8 && new Set(ns).size === 8;
      }),
    );
  });
});

// REQ: AC-16 / Design: design.md § Correctness properties – Geohash #2
describe('Property: no neighbour equals the input hash', () => {
  it('holds for random geohash-7 inputs', () => {
    fc.assert(
      fc.property(arbLat, arbLng, (lat, lng) => {
        const h = encode(lat, lng, 7);
        const ns = neighbours(h);
        return ns.every(n => n !== h);
      }),
    );
  });
});

// REQ: AC-16 / Design: design.md § Correctness properties – Geohash #3
describe('Property: symmetric adjacency — h appears in neighbours of each of its neighbours', () => {
  it('holds for random geohash-7 inputs', () => {
    fc.assert(
      fc.property(arbLat, arbLng, (lat, lng) => {
        const h = encode(lat, lng, 7);
        const ns = neighbours(h);
        // For each neighbour, check h is in that neighbour's neighbour list
        for (const n of ns) {
          const nns = neighbours(n);
          if (!nns.includes(h)) return false;
        }
        return true;
      }),
      { numRuns: 100 }, // limit for speed
    );
  });
});

// REQ: AC-16 / Design: design.md § Correctness properties – Geohash #4
describe('Property: encode(decode(h).lat, decode(h).lng, 7) === h (round-trip)', () => {
  it('holds for random geohash-7 inputs', () => {
    fc.assert(
      fc.property(arbLat, arbLng, (lat, lng) => {
        const h = encode(lat, lng, 7);
        const { lat: dLat, lng: dLng } = decode(h);
        return encode(dLat, dLng, 7) === h;
      }),
    );
  });
});

// REQ: AC-16 (never show exact metres)
describe('Property: toDistanceBand never returns exact metres', () => {
  it('always returns a band label string, not a number', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 10_000, noNaN: true }), (metres) => {
        const band = toDistanceBand(metres);
        // Must be one of the defined bands, never a numeric string like "47.3 m"
        const validBands = new Set(['<10 m', '~20 m', '~40 m', '~80 m', '~150 m', 'farther']);
        return validBands.has(band);
      }),
    );
  });
});

// Property: encode produces only valid geohash characters
describe('Property: encode produces valid base-32 geohash characters', () => {
  const BASE32 = new Set('0123456789bcdefghjkmnpqrstuvwxyz');
  it('holds for random lat/lng/precision', () => {
    fc.assert(
      fc.property(arbLat, arbLng, arbPrecision, (lat, lng, precision) => {
        const h = encode(lat, lng, precision);
        return h.length === precision && [...h].every(c => BASE32.has(c));
      }),
    );
  });
});
