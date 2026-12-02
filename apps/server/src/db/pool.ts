/**
 * db/pool.ts — Postgres connection pool.
 *
 * Uses `pg` (Pool) when DATABASE_URL is set, or falls back to PGlite in
 * ./.data for development and tests.
 *
 * Rules: structure.md § Code conventions — all DB queries go through this pool.
 */

import pg from 'pg';
import { logger } from '../logger.js';

const { Pool } = pg;

export type DbPool = {
  query: (text: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
  connect: () => Promise<{
    query: (text: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
    release: () => void;
  }>;
};

let _pool: DbPool | null = null;

export async function getPool(): Promise<DbPool> {
  if (_pool) return _pool;

  if (process.env['DATABASE_URL']) {
    logger.info('Using Postgres pool via DATABASE_URL');
    const pgPool = new Pool({ connectionString: process.env['DATABASE_URL'] });
    _pool = pgPool as unknown as DbPool;
  } else {
    logger.info('DATABASE_URL not set — using PGlite (PGLITE_DIR or ./.data)');
    const { PGlite } = await import('@electric-sql/pglite');
    const pglite = new PGlite(process.env['PGLITE_DIR'] ?? './.data');
    await pglite.waitReady;
    // Wrap PGlite in a pg-compatible interface
    _pool = {
      query: async (text: string, values?: unknown[]) => {
        const result = await pglite.query(text, values as unknown[]);
        return { rows: result.rows as Record<string, unknown>[] };
      },
      connect: async () => {
        return {
          query: async (text: string, values?: unknown[]) => {
            const result = await pglite.query(text, values as unknown[]);
            return { rows: result.rows as Record<string, unknown>[] };
          },
          release: () => { /* no-op for PGlite */ },
        };
      },
    };
  }

  return _pool;
}

/** Reset for testing — allows tests to inject their own pool. */
export function setPool(pool: DbPool): void {
  _pool = pool;
}
