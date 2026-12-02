import { describe, test, expect } from 'vitest';
import fc from 'fast-check';
import { createHash, createHmac } from 'node:crypto';
import {
  sha256, hmacSha256, toHex, utf8, hmacHex, radioToken, buildPrint, looksLikeRawId, containsRawId,
  printSimilarity, toWeighted, radioLevel, radioEpoch, rssiWeight, isRadioToken,
} from '../src/radioprint.js';

describe('sha256 / hmac match node crypto', () => {
  test('sha256 property', () => {
    fc.assert(fc.property(fc.uint8Array({ maxLength: 300 }), (b) => {
      expect(toHex(sha256(b))).toBe(createHash('sha256').update(b).digest('hex'));
    }), { numRuns: 100 });
  });
  test('hmac property', () => {
    fc.assert(fc.property(fc.string({ maxLength: 120 }), fc.string({ maxLength: 120 }), (k, m) => {
      expect(toHex(hmacSha256(utf8(k), utf8(m)))).toBe(createHmac('sha256', k).update(m).digest('hex'));
    }), { numRuns: 100 });
  });
});

describe('tokens', () => {
  test('16 hex, stable per epoch key, differ across keys and ids', () => {
    const t = radioToken('key1', 'wifi', 'AA:BB:CC:DD:EE:FF');
    expect(isRadioToken(t)).toBe(true);
    expect(radioToken('key1', 'wifi', 'aa-bb-cc-dd-ee-ff')).toBe(t);
    expect(radioToken('key2', 'wifi', 'aa:bb:cc:dd:ee:ff')).not.toBe(t);
    expect(radioToken('key1', 'wifi', 'aa:bb:cc:dd:ee:00')).not.toBe(t);
  });
  test('buildPrint keeps no raw id and dedupes by strongest', () => {
    const p = buildPrint('k', [
      { kind: 'wifi', id: 'aa:bb:cc:dd:ee:ff', rssi: -80 },
      { kind: 'wifi', id: 'AA:BB:CC:DD:EE:FF', rssi: -50 },
      { kind: 'cell', id: '404-10-1234-56789', rssi: -90 },
    ]);
    expect(p).toHaveLength(2);
    expect(p[0]!.rssi).toBe(-50);
    expect(JSON.stringify(p)).not.toMatch(/aa:bb|404-10/i);
    expect(p.every((e) => isRadioToken(e.h))).toBe(true);
  });
});

describe('raw id detector', () => {
  test.each(['aa:bb:cc:dd:ee:ff', 'AA-BB-CC-DD-EE-FF', 'aabb.ccdd.eeff', 'aabbccddeeff', '404-10-1234-56789', '12345678', '404/10/77'])('flags %s', (s) => {
    expect(looksLikeRawId(s)).toBe(true);
  });
  test.each(['0123456789abcdef', 'wifi', 'building'])('allows %s', (s) => {
    expect(looksLikeRawId(s)).toBe(false);
  });
  test('any 16-hex token is never raw', () => {
    fc.assert(fc.property(fc.stringMatching(/^[0-9a-f]{16}$/), (t) => !looksLikeRawId(t)));
  });
  test('any MAC formatting is raw', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 255 }), { minLength: 6, maxLength: 6 }), fc.constantFrom(':', '-'), (b, sep) => {
      expect(looksLikeRawId(b.map((x) => x.toString(16).padStart(2, '0')).join(sep))).toBe(true);
    }));
  });
  test('containsRawId walks objects', () => {
    expect(containsRawId({ a: [{ bssid: 'x' }], b: { c: 'aa:bb:cc:dd:ee:ff' } })).toBe(true);
    expect(containsRawId({ a: [{ h: '0123456789abcdef' }] })).toBe(false);
  });
});

describe('similarity', () => {
  const entries = fc.array(fc.record({ h: fc.stringMatching(/^[0-9a-f]{4}$/), rssi: fc.integer({ min: -100, max: -30 }) }), { maxLength: 20 });
  test('symmetric, in [0,1], identical = 1', () => {
    fc.assert(fc.property(entries, entries, (a, b) => {
      const wa = toWeighted(a), wb = toWeighted(b);
      const s = printSimilarity(wa, wb);
      expect(s).toBeCloseTo(printSimilarity(wb, wa), 10);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(1 + 1e-12);
      if (a.length) expect(printSimilarity(wa, wa)).toBeCloseTo(1, 10);
    }));
  });
  test('disjoint = 0 and levels', () => {
    expect(printSimilarity(toWeighted([{ h: 'a', rssi: -50 }]), toWeighted([{ h: 'b', rssi: -50 }]))).toBe(0);
    expect(radioLevel(0.5)).toBe('building');
    expect(radioLevel(0.3)).toBe('street');
    expect(radioLevel(0.19)).toBeNull();
  });
  test('weights and epoch', () => {
    expect(rssiWeight(-30)).toBe(1);
    expect(rssiWeight(-120)).toBe(0.05);
    expect(radioEpoch(0)).toBe(0);
    expect(radioEpoch(15 * 60 * 1000)).toBe(1);
  });
});
