/**
 * apps/server/src/index.ts — Hearby API server entry point.
 *
 * Stack: Node 22 + TypeScript + Express + zod + pg/PGlite + pino + helmet + JWT + ws
 * Binds to 127.0.0.1 in development (port 47100 by default).
 *
 * Design: tech.md § Stack
 */

import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import { createServer } from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import rateLimit from 'express-rate-limit';
import { logger } from './logger.js';
import { getPool } from './db/pool.js';
import { runMigrations } from './db/migrate.js';
import { createGateway } from './ws/gateway.js';
import { authRouter } from './routes/auth.js';
import { presenceRouter } from './routes/presence.js';
import { jobsRouter, offersRouter } from './routes/jobs.js';
import { bookingsRouter } from './routes/bookings.js';
import { demandRouter } from './routes/demand.js';
import { earningsRouter } from './routes/earnings.js';
import { reportsRouter } from './routes/reports.js';
import { demoRouter } from './routes/demo.js';
import { radioRouter } from './routes/radio.js';
import { startExpiryJob } from './jobs/expiry.js';

const PORT = Number(process.env['PORT'] ?? 47100);
const HOST = process.env['HOST'] ?? '127.0.0.1';

export async function createApp() {
  const pool = await getPool();
  await runMigrations(pool);

  const app = express();

  // Behind nginx / Docker: take the client address from X-Forwarded-For only when the hop is a private network,
  // so per-visitor rate limits work and nobody on the internet can spoof their address.
  app.set('trust proxy', process.env['TRUST_PROXY'] ?? 'loopback, linklocal, uniquelocal');

  // Security headers
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

  // CORS for the Expo web build (bearer-token auth, no cookies). Restrict with CORS_ORIGIN in production.
  const corsOrigin = process.env['CORS_ORIGIN'] ?? '*';
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', corsOrigin);
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Vary', 'Origin');
    if (req.method === 'OPTIONS') { res.sendStatus(204); return; }
    next();
  });

  // Parse JSON bodies
  app.use(express.json({ limit: '64kb' }));

  // Rate limiting (stateless — compatible with pm2 cluster)
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,  // 15 minutes
    max: 20,
    message: { ok: false, error: { code: 'RATE_LIMITED', message: 'Too many requests' } },
    standardHeaders: true,
    legacyHeaders: false,
  });
  const jobLimiter = rateLimit({
    windowMs: 60 * 1000,  // 1 minute
    max: 10,
    message: { ok: false, error: { code: 'RATE_LIMITED', message: 'Too many job posts' } },
    standardHeaders: true,
    legacyHeaders: false,
  });

  // Health check (no auth required)
  app.get('/healthz', (_req, res) => {
    res.json({ ok: true, status: 'ok' });
  });

  // Routes
  app.use('/v1/auth', authLimiter, authRouter);
  app.use('/v1/presence', presenceRouter);
  app.use('/v1', presenceRouter);        // GET /v1/channel, GET /v1/channel/messages
  app.use('/v1/jobs', jobLimiter, jobsRouter);
  app.use('/v1/offers', offersRouter);
  app.use('/v1/bookings', bookingsRouter);
  app.use('/v1/demand', demandRouter);
  app.use('/v1/earnings', earningsRouter);
  app.use('/v1/reports', reportsRouter);
  app.use('/v1/demo', demoRouter);
  app.use('/v1/radio', radioRouter);

  // Static front ends: landing at /, Expo web export at /app/ (single origin for the demo).
  const here = path.dirname(fileURLToPath(import.meta.url));
  const publicDir = process.env['PUBLIC_DIR'] ?? path.resolve(here, '../public');
  const landingDir = path.join(publicDir, 'landing');
  const webDir = path.join(publicDir, 'app');
  if (fs.existsSync(webDir)) {
    app.use('/app', express.static(webDir, { index: 'index.html' }));
    // SPA fallback for client-side routes under /app/
    app.get('/app/*', (_req, res) => res.sendFile(path.join(webDir, 'index.html')));
  }
  if (fs.existsSync(landingDir)) {
    app.use(express.static(landingDir, { index: 'index.html' }));
  }

  // 404 handler
  app.use((_req, res) => {
    res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });

  // Error handler
  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    logger.error({ err }, 'Unhandled error');
    res.status(500).json({ ok: false, error: { code: 'INTERNAL', message: 'Internal server error' } });
  });

  return { app, pool };
}

export async function startServer() {
  const secret = process.env['JWT_SECRET'];
  if (process.env['NODE_ENV'] === 'production' && (!secret || secret.length < 32 || secret === 'dev-secret-change-in-production')) {
    throw new Error('JWT_SECRET must be set to 32+ random characters in production (the Docker image makes one for you)');
  }
  const { app, pool } = await createApp();

  const httpServer = createServer(app);

  // WebSocket gateway at /rt
  const wss = new WebSocketServer({ server: httpServer, path: '/rt' });
  createGateway(wss, pool);

  // Start offer expiry background job
  const expiryJob = startExpiryJob(pool);

  httpServer.listen(PORT, HOST, () => {
    logger.info({ host: HOST, port: PORT }, 'Hearby server started');
  });

  // Graceful shutdown
  process.on('SIGTERM', () => {
    logger.info('SIGTERM received — shutting down');
    clearInterval(expiryJob);
    httpServer.close(() => process.exit(0));
  });
  process.on('SIGINT', () => {
    logger.info('SIGINT received — shutting down');
    clearInterval(expiryJob);
    httpServer.close(() => process.exit(0));
  });

  return httpServer;
}

// Only start if this is the main module
const isMain = process.argv[1]?.endsWith('index.js');
if (isMain) {
  startServer().catch((err) => {
    logger.error({ err }, 'Failed to start server');
    process.exit(1);
  });
}
