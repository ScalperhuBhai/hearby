-- 012_sandbox.sql: private demo neighbourhoods, one per visitor ("Demo neighbourhood" on a public URL).
-- A sandbox user carries the sandbox id; real accounts have sandbox = NULL.
-- Handles stay unique among real accounts and within one sandbox, so every visitor sees the same clean handles.
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS sandbox TEXT;
ALTER TABLE "user" DROP CONSTRAINT IF EXISTS user_handle_key;
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_handle_real ON "user"(handle) WHERE sandbox IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_handle_sandbox ON "user"(sandbox, handle) WHERE sandbox IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_user_sandbox_created ON "user"(sandbox, created_at) WHERE sandbox IS NOT NULL;
