/**
 * geo.ts — geohash encode/decode, neighbour lookup, Haversine distance,
 * distance bands, and location privacy rounding.
 *
 * Pure TypeScript; no external geohash library.
 *
 * Requirements: AC-16 (distance bands), AC-12 (demand map privacy)
 * Design: design.md § Geohash helpers
 */

// ---------------------------------------------------------------------------
// Base-32 alphabet (Gustavo Niemeyer's geohash alphabet)
// ---------------------------------------------------------------------------

const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';
const BASE32_MAP: Record<string, number> = {};
for (let i = 0; i < BASE32.length; i++) {
  BASE32_MAP[BASE32[i] as string] = i;
}

// ---------------------------------------------------------------------------
// Encode
// ---------------------------------------------------------------------------

/**
 * Encode (lat, lng) to a geohash string of the given precision.
 * Default precision 7 gives cells roughly 150 m × 150 m.
 */
export function encode(lat: number, lng: number, precision = 7): string {
  if (lat < -90 || lat > 90) throw new RangeError(`lat out of range: ${lat}`);
  if (lng < -180 || lng > 180) throw new RangeError(`lng out of range: ${lng}`);
  if (precision < 1 || precision > 12) throw new RangeError(`precision out of range: ${precision}`);

  let minLat = -90, maxLat = 90;
  let minLng = -180, maxLng = 180;
  let hash = '';
  let bits = 0;
  let charIndex = 0;
  let isLng = true; // geohash interleaves longitude bits first

  while (hash.length < precision) {
    if (isLng) {
      const mid = (minLng + maxLng) / 2;
      if (lng >= mid) {
        charIndex = (charIndex << 1) | 1;
        minLng = mid;
      } else {
        charIndex = charIndex << 1;
        maxLng = mid;
      }
    } else {
      const mid = (minLat + maxLat) / 2;
      if (lat >= mid) {
        charIndex = (charIndex << 1) | 1;
        minLat = mid;
      } else {
        charIndex = charIndex << 1;
        maxLat = mid;
      }
    }
    isLng = !isLng;
    bits++;

    if (bits === 5) {
      hash += BASE32[charIndex];
      bits = 0;
      charIndex = 0;
    }
  }

  return hash;
}

// ---------------------------------------------------------------------------
// Decode
// ---------------------------------------------------------------------------

export interface LatLng {
  lat: number;
  lng: number;
}

export interface BBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

/** Decode a geohash to its bounding box. */
export function decodeBBox(hash: string): BBox {
  let minLat = -90, maxLat = 90;
  let minLng = -180, maxLng = 180;
  let isLng = true;

  for (const ch of hash) {
    const val = BASE32_MAP[ch];
    if (val === undefined) throw new Error(`Invalid geohash char: '${ch}'`);
    for (let bitPos = 4; bitPos >= 0; bitPos--) {
      const bit = (val >> bitPos) & 1;
      if (isLng) {
        const mid = (minLng + maxLng) / 2;
        if (bit === 1) minLng = mid; else maxLng = mid;
      } else {
        const mid = (minLat + maxLat) / 2;
        if (bit === 1) minLat = mid; else maxLat = mid;
      }
      isLng = !isLng;
    }
  }

  return { minLat, maxLat, minLng, maxLng };
}

/** Decode a geohash to its centre point. */
export function decode(hash: string): LatLng {
  const { minLat, maxLat, minLng, maxLng } = decodeBBox(hash);
  return {
    lat: (minLat + maxLat) / 2,
    lng: (minLng + maxLng) / 2,
  };
}

// ---------------------------------------------------------------------------
// Neighbours
// ---------------------------------------------------------------------------

/**
 * Neighbour / border tables from the original geohash-js implementation by
 * David Troy (public domain). Reproduced here as plain string literals.
 *
 * The even/odd parity of a cell's hash length determines which row to use.
 */
const NEIGHBOR_TABLE: {
  n: { even: string; odd: string };
  s: { even: string; odd: string };
  e: { even: string; odd: string };
  w: { even: string; odd: string };
} = {
  n: {
    even: 'p0r21436x8zb9dcf5h7kjnmqesgutwvy',
    odd:  'bc01fg45telegramhijklmnopqrstuvwx89',
  },
  s: {
    even: '14365h7k9dcfesgujnmqp0r2twvyx8zb',
    odd:  '238967debc01fg45telegramhijklmnopqrstuv',
  },
  e: {
    even: 'bc01fg45238967deuvhjyznpkmstqrwx',
    odd:  'p0r21436x8zb9dcf5h7kjnmqesgutwvy',
  },
  w: {
    even: '238967debc01fg45uvhjyznpkmstqrwx',
    odd:  '14365h7k9dcfesgujnmqp0r2twvyx8zb',
  },
};

// Because the string-index approach above had stray text, we use the
// canonical bit-arithmetic approach below instead.

/**
 * adjacentHash — compute the geohash cell adjacent to `hash` in direction `dir`.
 *
 * Uses bit manipulation on the decoded bounding box: shift the centre of the
 * target cell by one cell-width in the requested direction, then re-encode.
 */
function adjacentHash(hash: string, dir: 'n' | 's' | 'e' | 'w'): string {
  const { minLat, maxLat, minLng, maxLng } = decodeBBox(hash);
  const precision = hash.length;

  const latSpan = maxLat - minLat;
  const lngSpan = maxLng - minLng;
  const centreLat = (minLat + maxLat) / 2;
  const centreLng = (minLng + maxLng) / 2;

  let targetLat = centreLat;
  let targetLng = centreLng;

  switch (dir) {
    case 'n': targetLat = centreLat + latSpan; break;
    case 's': targetLat = centreLat - latSpan; break;
    case 'e': targetLng = centreLng + lngSpan; break;
    case 'w': targetLng = centreLng - lngSpan; break;
  }

  // Clamp to valid range
  targetLat = Math.max(-90, Math.min(90, targetLat));
  targetLng = ((targetLng + 180) % 360 + 360) % 360 - 180; // wrap longitude

  return encode(targetLat, targetLng, precision);
}

/**
 * Return the 8 neighbours of a geohash cell (N, NE, E, SE, S, SW, W, NW).
 * None of them equals the input hash.
 *
 * Property: neighbours(h) returns exactly 8 distinct elements, none equal h.
 * Design: design.md § Geohash helpers
 */
export function neighbours(hash: string): [string, string, string, string, string, string, string, string] {
  const n  = adjacentHash(hash, 'n');
  const s  = adjacentHash(hash, 's');
  const e  = adjacentHash(hash, 'e');
  const w  = adjacentHash(hash, 'w');
  const ne = adjacentHash(n,    'e');
  const se = adjacentHash(s,    'e');
  const sw = adjacentHash(s,    'w');
  const nw = adjacentHash(n,    'w');
  return [n, ne, e, se, s, sw, w, nw];
}

// Suppress unused import of NEIGHBOR_TABLE
void NEIGHBOR_TABLE;

// ---------------------------------------------------------------------------
// Haversine distance
// ---------------------------------------------------------------------------

const EARTH_RADIUS_M = 6_371_000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Haversine distance in metres between two (lat, lng) points.
 * Design: design.md § Geohash helpers
 */
export function distanceM(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

// ---------------------------------------------------------------------------
// Distance bands  (AC-16)
// ---------------------------------------------------------------------------

/**
 * Distance band labels — displayed to users instead of exact metres.
 * Never an exact number.
 */
export type DistanceBand = '<10 m' | '~20 m' | '~40 m' | '~80 m' | '~150 m' | 'farther';

/**
 * Convert a distance in metres to the nearest (rounded-up) display band.
 *
 * AC-16: never return exact coordinates or exact metres to another user.
 */
export function toDistanceBand(metres: number): DistanceBand {
  if (metres < 10)  return '<10 m';
  if (metres < 20)  return '~20 m';
  if (metres < 40)  return '~40 m';
  if (metres < 80)  return '~80 m';
  if (metres < 150) return '~150 m';
  return 'farther';
}

// ---------------------------------------------------------------------------
// Privacy: round a location to its geohash-7 cell centre
// ---------------------------------------------------------------------------

/**
 * Round a precise (lat, lng) to its geohash-7 cell centre.
 * Used when any user's location must be shared publicly — the caller gets
 * the cell centre, not the exact point.
 *
 * Precision 7 → ~150 m × 150 m cell; anonymises exact position.
 */
export function roundToCell(lat: number, lng: number, precision = 7): LatLng {
  const hash = encode(lat, lng, precision);
  return decode(hash);
}

/** Return the geohash-7 cell for a location. */
export function geohashForLocation(lat: number, lng: number): string {
  return encode(lat, lng, 7);
}

/** All 9 cells covering a location: the cell itself plus its 8 neighbours. */
export function coveringCells(lat: number, lng: number): [string, ...string[]] {
  const h = geohashForLocation(lat, lng);
  return [h, ...neighbours(h)];
}
