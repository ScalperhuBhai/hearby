/**
 * tests/helpers/pglite.ts — PGlite test database helper.
 *
 * Spins up an in-process PGlite instance, runs all migrations, and returns
 * a pg-compatible pool for use in integration tests.
 *
 * Rules: structure.md § Testing conventions
 */

import { PGlite } from '@electric-sql/pglite';
import type { DbPool } from '../../src/db/pool.js';

export interface TestDb {
  pool: DbPool;
  close: () => Promise<void>;
}

export async function createTestDb(): Promise<TestDb> {
  const pglite = new PGlite();
  await pglite.waitReady;

  const pool: DbPool = {
    query: async (text: string, values?: unknown[]) => {
      const result = await pglite.query<Record<string, unknown>>(text, values as unknown[]);
      return { rows: result.rows };
    },
    connect: async () => {
      return {
        query: async (text: string, values?: unknown[]) => {
          const result = await pglite.query<Record<string, unknown>>(text, values as unknown[]);
          return { rows: result.rows };
        },
        release: () => { /* no-op */ },
      };
    },
  };

  // Run migrations
  const { runMigrations } = await import('../../src/db/migrate.js');
  await runMigrations(pool);

  return {
    pool,
    close: async () => {
      await pglite.close();
    },
  };
}
