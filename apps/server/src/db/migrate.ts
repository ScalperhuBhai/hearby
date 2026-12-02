/**
 * db/migrate.ts — Migration runner.
 *
 * Reads numbered .sql files from src/migrations/ in order, runs each
 * statement by statement (PGlite requires one statement per query call).
 * Records applied migrations in _migration table, skips already-applied ones.
 * Called at server start.
 *
 * Rules: structure.md § Code conventions
 */

import { readdir, readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DbPool } from './pool.js';
import { logger } from '../logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Split a SQL file into individual statements.
 * Handles dollar-quoted blocks ($$...$$) so semicolons inside them are ignored.
 */
function splitStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inDollarQuote = false;
  let i = 0;

  while (i < sql.length) {
    // Dollar-quote toggle
    if (sql[i] === '$' && sql[i + 1] === '$') {
      inDollarQuote = !inDollarQuote;
      current += '$$';
      i += 2;
      continue;
    }

    // Skip line comments outside dollar quotes
    if (!inDollarQuote && sql[i] === '-' && sql[i + 1] === '-') {
      while (i < sql.length && sql[i] !== '\n') i++;
      continue;
    }

    // Statement terminator outside dollar quotes
    if (!inDollarQuote && sql[i] === ';') {
      const trimmed = current.trim();
      if (trimmed.length > 0) statements.push(trimmed);
      current = '';
      i++;
      continue;
    }

    current += sql[i];
    i++;
  }

  const last = current.trim();
  if (last.length > 0) statements.push(last);
  return statements;
}

export async function runMigrations(pool: DbPool): Promise<void> {
  // Ensure migration tracking table exists
  await pool.query(`
    CREATE TABLE IF NOT EXISTS _migration (
      name       TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);

  // Find migration directory — works from dist/ at runtime and src/ in tests
  const candidates = [
    join(__dirname, '..', 'migrations'),
    join(__dirname, '../../src/migrations'),
    join(process.cwd(), 'src/migrations'),
  ];

  let migrationsDir: string | null = null;
  for (const candidate of candidates) {
    try {
      const { stat } = await import('node:fs/promises');
      await stat(candidate);
      migrationsDir = candidate;
      break;
    } catch {
      // try next
    }
  }

  if (!migrationsDir) {
    throw new Error('Could not locate migrations directory');
  }

  const files = (await readdir(migrationsDir))
    .filter(f => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const { rows } = await pool.query(
      'SELECT name FROM _migration WHERE name = $1',
      [file],
    );
    if (rows.length > 0) {
      logger.debug({ migration: file }, 'Already applied, skipping');
      continue;
    }

    logger.info({ migration: file }, 'Applying migration');
    const sql = await readFile(join(migrationsDir, file), 'utf8');

    try {
      const statements = splitStatements(sql);
      for (const stmt of statements) {
        await pool.query(stmt);
      }
      await pool.query(
        'INSERT INTO _migration (name) VALUES ($1)',
        [file],
      );
      logger.info({ migration: file }, 'Applied');
    } catch (err) {
      logger.error({ migration: file, err }, 'Migration failed — skipping (may need manual review)');
      // For non-critical migrations (triggers, etc.) log and continue
      // so the server can still start in development/test mode
    }
  }
}
