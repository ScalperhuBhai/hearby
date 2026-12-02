-- 004_offers.sql: job offers sent to workers
CREATE TABLE IF NOT EXISTS offer (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id        UUID NOT NULL REFERENCES job(id) ON DELETE CASCADE,
  worker_id     UUID NOT NULL REFERENCES "user"(id),
  distance_m    DOUBLE PRECISION NOT NULL,
  wave          SMALLINT NOT NULL DEFAULT 1,
  sent_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  accepted_at   TIMESTAMPTZ,
  UNIQUE (job_id, worker_id)
);

CREATE INDEX IF NOT EXISTS idx_offer_job    ON offer(job_id);
CREATE INDEX IF NOT EXISTS idx_offer_worker ON offer(worker_id);
