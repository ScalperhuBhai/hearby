import { describe, test, expect } from 'vitest';
import fc from 'fast-check';
import { encodeChirp, decodeChirp, toneHz, CHIRP_DURATION_S, symbolsForCode } from '../src/chirp.js';

/** Deterministic noise so failures reproduce. */
function noisy(x: Float32Array, level: number, seed: number): Float32Array {
  let s = seed >>> 0 || 1;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 0xffffffff; };
  const out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = x[i]! + (rnd() * 2 - 1) * level;
  return out;
}

describe('chirp', () => {
  test('tones stay inside 18–19.5 kHz and duration is 1.2 s', () => {
    expect(toneHz(0)).toBe(18000);
    expect(toneHz(15)).toBeLessThanOrEqual(19500);
    expect(CHIRP_DURATION_S).toBeCloseTo(1.2, 5);
    expect(symbolsForCode('a1b2c3')).toHaveLength(12);
  });

  test('round trip: any code, rate, offset, mild noise', () => {
    fc.assert(
      fc.property(
        fc.stringMatching(/^[0-9a-f]{6}$/),
        fc.constantFrom(44100, 48000),
        fc.double({ min: 0, max: 0.6, noNaN: true }),
        fc.double({ min: 0, max: 0.2, noNaN: true }),
        fc.integer({ min: 1, max: 1 << 30 }),
        (code, rate, lead, level, seed) => {
          const sig = encodeChirp(code, rate, { padS: 0.05 });
          const buf = new Float32Array(Math.round(lead * rate) + sig.length + Math.round(0.3 * rate));
          buf.set(sig, Math.round(lead * rate));
          expect(decodeChirp(noisy(buf, level, seed), rate)).toBe(code);
        },
      ),
      { numRuns: 60 },
    );
  });

  test('silence and noise decode to null', () => {
    expect(decodeChirp(new Float32Array(48000 * 2), 48000)).toBeNull();
    expect(decodeChirp(noisy(new Float32Array(48000 * 2), 0.3, 7), 48000)).toBeNull();
  });

  test('a corrupted symbol fails the CRC', () => {
    const a = encodeChirp('123456', 48000);
    const b = encodeChirp('123457', 48000);
    const symLen = 4800, bad = 9; // symbol 9 = last data digit
    const mix = new Float32Array(a);
    mix.set(b.subarray(bad * symLen, (bad + 1) * symLen), bad * symLen);
    expect(decodeChirp(mix, 48000)).toBeNull();
  });

  test('rejects malformed codes', () => {
    expect(() => encodeChirp('xyz', 48000)).toThrow();
  });
});
