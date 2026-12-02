-- 003_jobs.sql: job postings
CREATE TABLE IF NOT EXISTS job (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  resident_id    UUID NOT NULL REFERENCES "user"(id),
  trade          TEXT NOT NULL CHECK (trade IN ('plumber', 'electrician', 'carpenter')),
  description    TEXT NOT NULL CHECK (char_length(description) BETWEEN 1 AND 120),
  schedule       TIMESTAMPTZ NOT NULL DEFAULT now(),   -- 'now' or future time
  geohash7       TEXT NOT NULL,
  lat            DOUBLE PRECISION NOT NULL,
  lng            DOUBLE PRECISION NOT NULL,
  price_min_paise BIGINT NOT NULL CHECK (price_min_paise >= 0),
  price_max_paise BIGINT NOT NULL CHECK (price_max_paise >= price_min_paise),
  state          TEXT NOT NULL DEFAULT 'posted'
                   CHECK (state IN ('posted','offered','accepted','on_the_way',
                                    'arrived','done','rated','cancelled','expired')),
  is_out_of_range BOOLEAN NOT NULL DEFAULT FALSE,
  offer_wave     SMALLINT NOT NULL DEFAULT 1,  -- 1 = first wave sent, 2 = second wave sent
  expires_at     TIMESTAMPTZ NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_job_resident  ON job(resident_id);
CREATE INDEX IF NOT EXISTS idx_job_geohash7  ON job(geohash7);
CREATE INDEX IF NOT EXISTS idx_job_state     ON job(state);
CREATE INDEX IF NOT EXISTS idx_job_expires   ON job(expires_at) WHERE state IN ('posted','offered');
