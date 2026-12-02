/**
 * tests/helpers/testApp.ts — Test application factory.
 *
 * Creates an Express app wired to a test PGlite pool, so integration tests
 * can call the HTTP routes directly without starting a real server.
 */

import express from 'express';
import helmet from 'helmet';
import { setPool } from '../../src/db/pool.js';
import { setPubSub } from '../../src/ws/pubsub.js';
import type { DbPool } from '../../src/db/pool.js';
import type { PubSub } from '../../src/ws/pubsub.js';
import { authRouter } from '../../src/routes/auth.js';
import { presenceRouter } from '../../src/routes/presence.js';
import { jobsRouter, offersRouter } from '../../src/routes/jobs.js';
import { bookingsRouter } from '../../src/routes/bookings.js';
import { demandRouter } from '../../src/routes/demand.js';
import { earningsRouter } from '../../src/routes/earnings.js';
import { reportsRouter } from '../../src/routes/reports.js';
import { demoRouter } from '../../src/routes/demo.js';
import { radioRouter } from '../../src/routes/radio.js';

/** Simple no-op in-memory pub/sub for tests. */
class NoopPubSub implements PubSub {
  private listeners = new Map<string, Set<(msg: string) => void>>();
  async publish(channel: string, message: string): Promise<void> {
    const set = this.listeners.get(channel);
    if (set) for (const fn of set) fn(message);
  }
  subscribe(channel: string, listener: (msg: string) => void): void {
    if (!this.listeners.has(channel)) this.listeners.set(channel, new Set());
    this.listeners.get(channel)!.add(listener);
  }
  unsubscribe(channel: string, listener: (msg: string) => void): void {
    this.listeners.get(channel)?.delete(listener);
  }
}

export function createTestApp(pool: DbPool) {
  setPool(pool);
  setPubSub(new NoopPubSub());

  const app = express();
  app.use(helmet());
  app.use(express.json());

  app.get('/healthz', (_req, res) => { res.json({ ok: true, status: 'ok' }); });
  app.use('/v1/auth', authRouter);
  app.use('/v1/presence', presenceRouter);
  app.use('/v1', presenceRouter);
  app.use('/v1/jobs', jobsRouter);
  app.use('/v1/offers', offersRouter);
  app.use('/v1/bookings', bookingsRouter);
  app.use('/v1/demand', demandRouter);
  app.use('/v1/earnings', earningsRouter);
  app.use('/v1/reports', reportsRouter);
  app.use('/v1/demo', demoRouter);
  app.use('/v1/radio', radioRouter);

  return app;
}
