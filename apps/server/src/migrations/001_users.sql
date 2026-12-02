-- 001_users.sql: core user accounts
CREATE TABLE IF NOT EXISTS "user" (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  handle          TEXT NOT NULL UNIQUE,
  phone_hash      TEXT,          -- SHA-256 of phone; nullable for handle-only accounts
  password_hash   TEXT,          -- bcrypt; nullable for phone-auth (future)
  role            TEXT NOT NULL CHECK (role IN ('resident', 'worker', 'both')),
  trade           TEXT CHECK (trade IN ('plumber', 'electrician', 'carpenter')),
  verified        BOOLEAN NOT NULL DEFAULT FALSE,
  rating_sum      INTEGER NOT NULL DEFAULT 0,
  rating_count    INTEGER NOT NULL DEFAULT 0,
  -- Trust level fields
  verified_jobs   INTEGER NOT NULL DEFAULT 0,  -- present-verified completed jobs
  report_frozen   BOOLEAN NOT NULL DEFAULT FALSE,
  only_trusted    BOOLEAN NOT NULL DEFAULT FALSE,  -- resident prefers trusted workers only
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_handle ON "user"(handle);
CREATE INDEX IF NOT EXISTS idx_user_role   ON "user"(role);
