#!/bin/sh
# Hearby container start: make a JWT secret once (kept in the /data volume), then start the server.
# Migrations run at start-up. Database: PGlite in /data unless DATABASE_URL points at Postgres 16.
set -e
if [ -z "$JWT_SECRET" ]; then
  [ -s /data/jwt-secret ] || node -e "process.stdout.write(require('crypto').randomBytes(48).toString('hex'))" > /data/jwt-secret
  JWT_SECRET=$(cat /data/jwt-secret); export JWT_SECRET
fi
cd /app/apps/server
exec node --import ./register.js dist/index.js
