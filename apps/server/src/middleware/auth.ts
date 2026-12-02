/**
 * middleware/auth.ts — JWT authentication middleware.
 *
 * Verifies JWT (HS256), attaches req.user = { id, role, trade, handle }.
 * Returns 401 on missing or invalid token.
 *
 * Design: design.md § Security notes
 */

import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export interface AuthUser {
  id: string;
  role: 'resident' | 'worker' | 'both';
  trade: string | null;
  handle: string;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers['authorization'];
  const token =
    (header?.startsWith('Bearer ') ? header.slice(7) : null) ??
    (req.query['token'] as string | undefined) ??
    null;

  if (!token) {
    res.status(401).json({ ok: false, error: { code: 'UNAUTHORIZED', message: 'Missing token' } });
    return;
  }

  try {
    const secret = process.env['JWT_SECRET'] ?? 'dev-secret-change-in-production';
    const payload = jwt.verify(token, secret) as AuthUser & Record<string, unknown>;
    req.user = {
      id: payload.id,
      role: payload.role,
      trade: payload.trade ?? null,
      handle: payload.handle,
    };
    next();
  } catch {
    res.status(401).json({ ok: false, error: { code: 'UNAUTHORIZED', message: 'Invalid token' } });
  }
}

export function signToken(user: AuthUser): string {
  const secret = process.env['JWT_SECRET'] ?? 'dev-secret-change-in-production';
  return jwt.sign(
    { id: user.id, role: user.role, trade: user.trade, handle: user.handle },
    secret,
    { expiresIn: '7d' },
  );
}
