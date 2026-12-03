/**
 * routes/auth.ts — Register and login routes.
 *
 * POST /v1/auth/register — handle-only or handle+password signup
 * POST /v1/auth/login    — login with handle + password
 * POST /v1/auth/dev-login — demo quick login (dev/test only)
 *
 * Design: design.md § API routes; requirements.md US-22 (no phone in responses)
 */

import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { getPool } from '../db/pool.js';
import { signToken, requireAuth } from '../middleware/auth.js';
import { logger } from '../logger.js';

export const authRouter = Router();

const registerSchema = z.object({
  handle: z.string().min(2).max(32).regex(/^[a-zA-Z0-9_-]+$/, 'Handle must be alphanumeric'),
  password: z.string().min(8).max(128),
  role: z.enum(['resident', 'worker', 'both']),
  trade: z.enum(['plumber', 'electrician', 'carpenter']).nullable().optional(),
});

const loginSchema = z.object({
  handle: z.string().min(1),
  password: z.string().min(1),
});

authRouter.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ ok: false, error: { code: 'VALIDATION', message: parsed.error.message } });
    return;
  }
  const { handle, password, role, trade } = parsed.data;

  if (role === 'worker' && !trade) {
    res.status(422).json({ ok: false, error: { code: 'VALIDATION', message: 'Workers must specify a trade' } });
    return;
  }

  const pool = await getPool();
  const { rows: existing } = await pool.query(
    'SELECT id FROM "user" WHERE handle = $1 AND sandbox IS NULL',
    [handle],
  );
  if (existing.length > 0) {
    res.status(409).json({ ok: false, error: { code: 'CONFLICT', message: 'Handle already taken' } });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const id = uuidv4();
  await pool.query(
    `INSERT INTO "user" (id, handle, password_hash, role, trade)
     VALUES ($1, $2, $3, $4, $5)`,
    [id, handle, passwordHash, role, trade ?? null],
  );

  const token = signToken({ id, handle, role, trade: trade ?? null });
  res.status(201).json({ ok: true, data: { token, user: { id, handle, role, trade: trade ?? null } } });
});

authRouter.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ ok: false, error: { code: 'VALIDATION', message: parsed.error.message } });
    return;
  }
  const { handle, password } = parsed.data;

  const pool = await getPool();
  const { rows } = await pool.query(
    'SELECT id, handle, password_hash, role, trade FROM "user" WHERE handle = $1 AND sandbox IS NULL',
    [handle],
  );

  if (!rows.length) {
    res.status(401).json({ ok: false, error: { code: 'UNAUTHORIZED', message: 'Invalid credentials' } });
    return;
  }
  const user = rows[0]!;
  const passwordHash = user['password_hash'] as string | null;
  if (!passwordHash) {
    res.status(401).json({ ok: false, error: { code: 'UNAUTHORIZED', message: 'No password set' } });
    return;
  }

  const ok = await bcrypt.compare(password, passwordHash);
  if (!ok) {
    res.status(401).json({ ok: false, error: { code: 'UNAUTHORIZED', message: 'Invalid credentials' } });
    return;
  }

  const id = user['id'] as string;
  const role = user['role'] as 'resident' | 'worker' | 'both';
  const trade = (user['trade'] as string | null) ?? null;
  const token = signToken({ id, handle, role, trade });
  res.json({ ok: true, data: { token, user: { id, handle, role, trade } } });
});

/** Dev-only: return a token for a named demo user without a password check. */
authRouter.post('/dev-login', async (req, res) => {
  if (process.env['NODE_ENV'] === 'production') {
    res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Not found' } });
    return;
  }
  const schema = z.object({ handle: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ ok: false, error: { code: 'VALIDATION', message: parsed.error.message } });
    return;
  }
  const pool = await getPool();
  const { rows } = await pool.query(
    'SELECT id, handle, role, trade FROM "user" WHERE handle = $1 AND sandbox IS NULL',
    [parsed.data.handle],
  );
  if (!rows.length) {
    res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'User not found — run seed first' } });
    return;
  }
  const u = rows[0]!;
  const id = u['id'] as string;
  const handle = u['handle'] as string;
  const role = u['role'] as 'resident' | 'worker' | 'both';
  const trade = (u['trade'] as string | null) ?? null;
  logger.info({ handle }, 'dev-login');
  res.json({ ok: true, data: { token: signToken({ id, handle, role, trade }), user: { id, handle, role, trade } } });
});

/** PATCH /v1/auth/settings — resident toggles "only trusted workers". */
authRouter.patch('/settings', requireAuth, async (req, res) => {
  const parsed = z.object({ onlyTrusted: z.boolean() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(422).json({ ok: false, error: { code: 'VALIDATION', message: parsed.error.message } });
    return;
  }
  const pool = await getPool();
  await pool.query('UPDATE "user" SET only_trusted = $1 WHERE id = $2', [parsed.data.onlyTrusted, req.user!.id]);
  res.json({ ok: true, data: { onlyTrusted: parsed.data.onlyTrusted } });
});
