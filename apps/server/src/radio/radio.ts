/**
 * radio/radio.ts — RadioPrint server helpers: epoch key, stored prints, scoring, presence and hear codes.
 * Spec: .kiro/specs/radioprint/design.md §2.1–2.5
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { hmacHex, radioEpoch, EPOCH_MS, printSimilarity, toWeighted, type WeightedEntry } from '@hearby/shared';
import { getPool } from '../db/pool.js';

export const PRINT_TTL_MINUTES = 15;
export const HEAR_CODE_TTL_S = 180;

function secret(): string {
  return process.env['RADIO_SECRET'] ?? process.env['JWT_SECRET'] ?? 'dev-secret-change-in-production';
}

export function epochInfo(nowMs: number = Date.now()) {
  const epoch = radioEpoch(nowMs);
  return {
    epoch,
    epochKey: hmacHex(secret(), `hearby-radio-epoch:${epoch}`),
    startsAt: new Date(epoch * EPOCH_MS).toISOString(),
    expiresAt: new Date((epoch + 1) * EPOCH_MS).toISOString(),
  };
}

function parseEntries(v: unknown): Array<{ h: string; rssi: number }> {
  const raw = typeof v === 'string' ? (JSON.parse(v) as unknown) : v;
  return Array.isArray(raw) ? (raw as Array<{ h: string; rssi: number }>) : [];
}

/** Fresh (≤15 min, current epoch) prints for the given users. Returns weighted entries by user id. */
export async function freshPrints(userIds?: string[]): Promise<Map<string, WeightedEntry[]>> {
  const pool = await getPool();
  const { epoch } = epochInfo();
  const params: unknown[] = [epoch, String(PRINT_TTL_MINUTES)];
  let where = `epoch = $1 AND created_at > now() - ($2 || ' minutes')::interval`;
  if (userIds) { params.push(userIds); where += ` AND user_id = ANY($3::uuid[])`; }
  const { rows } = await pool.query(`SELECT user_id, entries FROM radio_print WHERE ${where}`, params);
  const out = new Map<string, WeightedEntry[]>();
  for (const r of rows) out.set(r['user_id'] as string, toWeighted(parseEntries(r['entries'])));
  return out;
}

export async function purgeExpiredPrints(): Promise<void> {
  const pool = await getPool();
  await pool.query(`DELETE FROM radio_print WHERE created_at <= now() - ($1 || ' minutes')::interval`, [String(PRINT_TTL_MINUTES)]);
}

/** Score between two users' fresh prints, or null when either has none. */
export async function scoreUsers(a: string, b: string): Promise<number | null> {
  const m = await freshPrints([a, b]);
  const pa = m.get(a), pb = m.get(b);
  if (!pa || !pb) return null;
  return printSimilarity(pa, pb);
}

/** 4-digit presence code for a booking. The resident reads it out; the worker types it. */
export function presenceCodeFor(bookingId: string): string {
  const n = parseInt(hmacHex(secret(), `hearby-presence:${bookingId}`).slice(0, 8), 16) % 10000;
  return String(n).padStart(4, '0');
}

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

export async function issueHearCode(bookingId: string): Promise<{ code: string; expiresAt: string }> {
  const pool = await getPool();
  const code = randomBytes(3).toString('hex');
  const expiresAt = new Date(Date.now() + HEAR_CODE_TTL_S * 1000);
  await pool.query(
    `INSERT INTO hear_code (booking_id, code_hash, expires_at, used) VALUES ($1, $2, $3, FALSE)
     ON CONFLICT (booking_id) DO UPDATE SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at, used = FALSE`,
    [bookingId, sha(code), expiresAt.toISOString()],
  );
  return { code, expiresAt: expiresAt.toISOString() };
}

/** True and consumes the code when it matches the live, unused code. */
export async function consumeHearCode(bookingId: string, code: string): Promise<boolean> {
  const pool = await getPool();
  const { rows } = await pool.query(
    'SELECT code_hash, expires_at, used FROM hear_code WHERE booking_id = $1', [bookingId]);
  const r = rows[0];
  if (!r || r['used'] || new Date(r['expires_at'] as string).getTime() < Date.now()) return false;
  const a = Buffer.from(r['code_hash'] as string), b = Buffer.from(sha(code));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  const upd = await pool.query(
    'UPDATE hear_code SET used = TRUE WHERE booking_id = $1 AND used = FALSE RETURNING booking_id', [bookingId]);
  return (upd.rows?.length ?? 0) > 0;
}

/** Failed-guess limiter for the short codes (5 misses per booking per 10 minutes). */
const misses = new Map<string, { n: number; first: number }>();
export function codeLocked(bookingId: string): boolean {
  const m = misses.get(bookingId);
  if (!m) return false;
  if (Date.now() - m.first > 600_000) { misses.delete(bookingId); return false; }
  return m.n >= 5;
}
export function noteMiss(bookingId: string): void {
  const m = misses.get(bookingId);
  if (!m || Date.now() - m.first > 600_000) misses.set(bookingId, { n: 1, first: Date.now() });
  else m.n += 1;
}
export function resetMisses(): void { misses.clear(); }
