/**
 * radioprint.ts — Hearby RadioPrint: "phones that hear the same radio sky are neighbours".
 *
 * Pure TypeScript, synchronous, no I/O. Includes its own SHA-256/HMAC so it runs
 * on Hermes (no crypto.subtle) and in Node alike.
 *
 * Spec: .kiro/specs/radioprint/design.md §2.1–2.3
 */

export const EPOCH_MS = 15 * 60 * 1000;
export const MAX_PRINT_ENTRIES = 64;
export const MATCH_BUILDING = 0.5;
export const MATCH_STREET = 0.2;

export type RadioKind = 'wifi' | 'cell' | 'ble';
export type RadioLevel = 'building' | 'street';

export interface PrintEntry { k: RadioKind; h: string; rssi: number }

export function radioEpoch(nowMs: number = Date.now()): number {
  return Math.floor(nowMs / EPOCH_MS);
}

// ---------------------------------------------------------------------------
// SHA-256 / HMAC-SHA256 (sync)
// ---------------------------------------------------------------------------

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function utf8(s: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) {
      c = 0x10000 + ((c - 0xd800) << 10) + (s.charCodeAt(++i) - 0xdc00);
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return Uint8Array.from(out);
}

export function sha256(data: Uint8Array): Uint8Array {
  const len = data.length;
  const padded = new Uint8Array(((len + 9 + 63) >> 6) << 6);
  padded.set(data);
  padded[len] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(padded.length - 8, Math.floor((len * 8) / 0x100000000));
  dv.setUint32(padded.length - 4, (len * 8) >>> 0);
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15]!, b = w[i - 2]!;
      const s0 = rotr(a, 7) ^ rotr(a, 18) ^ (a >>> 3);
      const s1 = rotr(b, 17) ^ rotr(b, 19) ^ (b >>> 10);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = [h[0]!, h[1]!, h[2]!, h[3]!, h[4]!, h[5]!, h[6]!, h[7]!];
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[i]! + w[i]!) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0]! + a) >>> 0; h[1] = (h[1]! + b) >>> 0; h[2] = (h[2]! + c) >>> 0; h[3] = (h[3]! + d) >>> 0;
    h[4] = (h[4]! + e) >>> 0; h[5] = (h[5]! + f) >>> 0; h[6] = (h[6]! + g) >>> 0; h[7] = (h[7]! + hh) >>> 0;
  }
  const out = new Uint8Array(32);
  const odv = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) odv.setUint32(i * 4, h[i]!);
  return out;
}

export function hmacSha256(key: Uint8Array, msg: Uint8Array): Uint8Array {
  let k = key.length > 64 ? sha256(key) : key;
  const kp = new Uint8Array(64);
  kp.set(k);
  const inner = new Uint8Array(64 + msg.length);
  const outer = new Uint8Array(64 + 32);
  for (let i = 0; i < 64; i++) { inner[i] = kp[i]! ^ 0x36; outer[i] = kp[i]! ^ 0x5c; }
  inner.set(msg, 64);
  outer.set(sha256(inner), 64);
  return sha256(outer);
}

export function toHex(b: Uint8Array): string {
  let s = '';
  for (const x of b) s += x.toString(16).padStart(2, '0');
  return s;
}

/** HMAC-SHA256 of utf8 strings, hex encoded. */
export function hmacHex(key: string, msg: string): string {
  return toHex(hmacSha256(utf8(key), utf8(msg)));
}

// ---------------------------------------------------------------------------
// Tokens
// ---------------------------------------------------------------------------

/** Lower-case; MACs lose separators; cell ids use '-' as separator. */
export function normaliseId(kind: RadioKind, raw: string): string {
  const s = raw.trim().toLowerCase();
  if (kind === 'cell') return s.replace(/[^0-9a-z]+/g, '-');
  return s.replace(/[^0-9a-f]/g, '');
}

/** token = HMAC(epochKey, kind:id) truncated to 8 bytes (16 hex chars). */
export function radioToken(epochKey: string, kind: RadioKind, rawId: string): string {
  return hmacHex(epochKey, `${kind}:${normaliseId(kind, rawId)}`).slice(0, 16);
}

/** RSSI (dBm) to a 0.05..1 weight; strong signal = near. */
export function rssiWeight(rssi: number): number {
  return Math.min(1, Math.max(0.05, (rssi + 95) / 55));
}

export function clampRssi(rssi: number): number {
  return Math.max(-120, Math.min(0, Math.round(rssi)));
}

/** Build print entries from raw scan results. Raw ids are not kept. */
export function buildPrint(
  epochKey: string,
  raw: ReadonlyArray<{ kind: RadioKind; id: string; rssi: number }>,
): PrintEntry[] {
  const best = new Map<string, PrintEntry>();
  for (const r of raw) {
    if (!r.id) continue;
    const h = radioToken(epochKey, r.kind, r.id);
    const rssi = clampRssi(r.rssi);
    const prev = best.get(h);
    if (!prev || rssi > prev.rssi) best.set(h, { k: r.kind, h, rssi });
  }
  return [...best.values()].sort((a, b) => b.rssi - a.rssi).slice(0, MAX_PRINT_ENTRIES);
}

// ---------------------------------------------------------------------------
// Privacy guard
// ---------------------------------------------------------------------------

const TOKEN_RE = /^[0-9a-f]{16}$/;
const MAC_SEP_RE = /^(?:[0-9a-f]{2}[:\-.]){5}[0-9a-f]{2}$/i;
const MAC_DOT_RE = /^(?:[0-9a-f]{4}\.){2}[0-9a-f]{4}$/i;
const MAC_PLAIN_RE = /^[0-9a-f]{12}$/i;
const CELL_RE = /^\d{1,10}(?:[-_/:.,]\d{1,10}){0,4}$/;

export function isRadioToken(s: string): boolean { return TOKEN_RE.test(s); }

/** True when a string looks like a raw BSSID/MAC or a cell id (not a hashed token). */
export function looksLikeRawId(s: string): boolean {
  const t = s.trim();
  if (TOKEN_RE.test(t)) return false;
  if (MAC_SEP_RE.test(t) || MAC_DOT_RE.test(t) || MAC_PLAIN_RE.test(t)) return true;
  if (CELL_RE.test(t)) return true;
  // Embedded MAC inside a longer string
  return /(?:[0-9a-f]{2}[:\-]){5}[0-9a-f]{2}/i.test(t);
}

/** Walk any JSON value and report whether any string in it looks like a raw id. */
export function containsRawId(v: unknown): boolean {
  if (typeof v === 'string') return looksLikeRawId(v);
  if (Array.isArray(v)) return v.some(containsRawId);
  if (v && typeof v === 'object') {
    return Object.entries(v as Record<string, unknown>).some(([k, x]) => looksLikeRawId(k) || containsRawId(x));
  }
  return false;
}

// ---------------------------------------------------------------------------
// Similarity
// ---------------------------------------------------------------------------

export interface WeightedEntry { h: string; w: number }

export function toWeighted(entries: ReadonlyArray<{ h: string; rssi: number }>): WeightedEntry[] {
  return entries.map((e) => ({ h: e.h, w: rssiWeight(e.rssi) }));
}

/** Σ min(wA, wB) / Σ max(wA, wB) over the union. Both empty → 0. */
export function printSimilarity(a: ReadonlyArray<WeightedEntry>, b: ReadonlyArray<WeightedEntry>): number {
  const ma = new Map<string, number>();
  for (const e of a) ma.set(e.h, Math.max(e.w, ma.get(e.h) ?? 0));
  const mb = new Map<string, number>();
  for (const e of b) mb.set(e.h, Math.max(e.w, mb.get(e.h) ?? 0));
  let mn = 0, mx = 0;
  for (const [h, wa] of ma) {
    const wb = mb.get(h) ?? 0;
    mn += Math.min(wa, wb); mx += Math.max(wa, wb);
  }
  for (const [h, wb] of mb) if (!ma.has(h)) mx += wb;
  return mx === 0 ? 0 : mn / mx;
}

export function radioLevel(score: number): RadioLevel | null {
  if (score >= MATCH_BUILDING) return 'building';
  if (score >= MATCH_STREET) return 'street';
  return null;
}
