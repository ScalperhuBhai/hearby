/**
 * chirp.ts — Hear handshake: a near-ultrasound MFSK frame carrying a 6-hex-digit code.
 *
 * This is SOUND, not radio. Pure TypeScript, Float32 samples in and out.
 * Frame: preamble (0,15,0,15) + 6 data digits + 2 CRC-8 digits = 12 symbols of 100 ms.
 * Tones: 18000 Hz + 90 Hz * n, n = 0..15 (18.0 to 19.35 kHz).
 *
 * Spec: .kiro/specs/radioprint/design.md §2.6
 */

export const CHIRP_BASE_HZ = 18000;
export const CHIRP_STEP_HZ = 90;
export const CHIRP_SYMBOL_S = 0.1;
export const CHIRP_PREAMBLE = [0, 15, 0, 15] as const;
export const CHIRP_CODE_DIGITS = 6;
export const CHIRP_SYMBOLS = CHIRP_PREAMBLE.length + CHIRP_CODE_DIGITS + 2;
export const CHIRP_DURATION_S = CHIRP_SYMBOLS * CHIRP_SYMBOL_S;

export const toneHz = (n: number): number => CHIRP_BASE_HZ + CHIRP_STEP_HZ * n;

/** CRC-8 (poly 0x07) over the code's digits. */
export function crc8(digits: ReadonlyArray<number>): number {
  let c = 0;
  for (const d of digits) {
    c ^= d & 0xf;
    for (let i = 0; i < 8; i++) c = c & 0x80 ? ((c << 1) ^ 0x07) & 0xff : (c << 1) & 0xff;
  }
  return c;
}

export function isChirpCode(code: string): boolean {
  return /^[0-9a-f]{6}$/.test(code);
}

/** Random 6-hex code for tests/demo (servers should use their own CSPRNG). */
export function symbolsForCode(code: string): number[] {
  if (!isChirpCode(code)) throw new Error('chirp code must be 6 lowercase hex digits');
  const digits = [...code].map((c) => parseInt(c, 16));
  const crc = crc8(digits);
  return [...CHIRP_PREAMBLE, ...digits, crc >> 4, crc & 0xf];
}

/** Render the chirp for `code` at `sampleRate`, with `leadS` seconds of silence before and after. */
export function encodeChirp(code: string, sampleRate: number, opts: { amplitude?: number; padS?: number } = {}): Float32Array {
  const amp = opts.amplitude ?? 0.5;
  const pad = Math.round((opts.padS ?? 0) * sampleRate);
  const symLen = Math.round(CHIRP_SYMBOL_S * sampleRate);
  const syms = symbolsForCode(code);
  const out = new Float32Array(pad * 2 + symLen * syms.length);
  const edge = Math.round(symLen * 0.08);
  syms.forEach((n, si) => {
    const w = (2 * Math.PI * toneHz(n)) / sampleRate;
    const base = pad + si * symLen;
    for (let i = 0; i < symLen; i++) {
      let env = 1;
      if (i < edge) env = 0.5 - 0.5 * Math.cos((Math.PI * i) / edge);
      else if (i >= symLen - edge) env = 0.5 - 0.5 * Math.cos((Math.PI * (symLen - 1 - i)) / edge);
      out[base + i] = amp * env * Math.sin(w * i);
    }
  });
  return out;
}

/** Goertzel power of `freq` over samples[start, start+len). */
function goertzel(x: Float32Array, start: number, len: number, freq: number, sampleRate: number): number {
  const coeff = 2 * Math.cos((2 * Math.PI * freq) / sampleRate);
  let s1 = 0, s2 = 0;
  for (let i = start; i < start + len; i++) {
    const s = x[i]! + coeff * s1 - s2;
    s2 = s1; s1 = s;
  }
  return s1 * s1 + s2 * s2 - coeff * s1 * s2;
}

/** Strongest tone index in one symbol window, with how much it dominates the rest. */
function bestTone(x: Float32Array, start: number, len: number, sampleRate: number): { n: number; ratio: number } {
  let best = -1, bestP = -1, total = 0;
  for (let n = 0; n < 16; n++) {
    const p = goertzel(x, start, len, toneHz(n), sampleRate);
    total += p;
    if (p > bestP) { bestP = p; best = n; }
  }
  return { n: best, ratio: total > 0 ? bestP / total : 0 };
}

/**
 * Find a valid frame anywhere in `samples`. Returns the 6-hex code or null.
 * Slides in quarter-symbol steps; requires the preamble, a dominant tone per symbol and a valid CRC.
 */
export function decodeChirp(samples: Float32Array, sampleRate: number): string | null {
  const symLen = Math.round(CHIRP_SYMBOL_S * sampleRate);
  const frameLen = symLen * CHIRP_SYMBOLS;
  const step = Math.max(1, Math.round(symLen / 4));
  const MIN_RATIO = 0.35;
  for (let off = 0; off + frameLen <= samples.length; off += step) {
    const first = bestTone(samples, off, symLen, sampleRate);
    if (first.n !== CHIRP_PREAMBLE[0] || first.ratio < MIN_RATIO) continue;
    const syms: number[] = [first.n];
    let ok = true;
    for (let s = 1; s < CHIRP_SYMBOLS; s++) {
      const t = bestTone(samples, off + s * symLen, symLen, sampleRate);
      if (t.ratio < MIN_RATIO) { ok = false; break; }
      if (s < CHIRP_PREAMBLE.length && t.n !== CHIRP_PREAMBLE[s]) { ok = false; break; }
      syms.push(t.n);
    }
    if (!ok) continue;
    const digits = syms.slice(CHIRP_PREAMBLE.length, CHIRP_PREAMBLE.length + CHIRP_CODE_DIGITS);
    const crc = (syms[CHIRP_SYMBOLS - 2]! << 4) | syms[CHIRP_SYMBOLS - 1]!;
    if (crc8(digits) === crc) return digits.map((d) => d.toString(16)).join('');
  }
  return null;
}
