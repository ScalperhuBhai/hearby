-- 005_bookings.sql: confirmed bookings and state history
CREATE TABLE IF NOT EXISTS booking (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id              UUID NOT NULL UNIQUE REFERENCES job(id),
  worker_id           UUID NOT NULL REFERENCES "user"(id),
  resident_id         UUID NOT NULL REFERENCES "user"(id),
  price_paise         BIGINT NOT NULL CHECK (price_paise > 0),
  commission_paise    BIGINT CHECK (commission_paise >= 0),
  worker_payout_paise BIGINT CHECK (worker_payout_paise >= 0),
  is_out_of_range     BOOLEAN NOT NULL DEFAULT FALSE,
  state               TEXT NOT NULL DEFAULT 'accepted'
                        CHECK (state IN ('accepted','on_the_way','arrived','done',
                                         'rated','cancelled','expired')),
  rating              SMALLINT CHECK (rating BETWEEN 1 AND 5),
  worker_lat_at_accept DOUBLE PRECISION,
  worker_lng_at_accept DOUBLE PRECISION,
  accepted_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  on_the_way_at       TIMESTAMPTZ,
  arrived_at          TIMESTAMPTZ,
  done_at             TIMESTAMPTZ,
  rated_at            TIMESTAMPTZ,
  cancelled_at        TIMESTAMPTZ,
  cancelled_by        TEXT CHECK (cancelled_by IN ('resident','worker')),
  share_token         TEXT UNIQUE,         -- opaque token for read-only share link
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS booking_event (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id  UUID NOT NULL REFERENCES booking(id) ON DELETE CASCADE,
  from_state  TEXT NOT NULL,
  to_state    TEXT NOT NULL,
  actor       TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS presence_proof (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id  UUID NOT NULL REFERENCES booking(id) ON DELETE CASCADE,
  method      TEXT NOT NULL CHECK (method IN ('radio','sound','code')),
  strength    REAL NOT NULL DEFAULT 1.0,  -- 0–1; radio > sound > code
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_booking_worker   ON booking(worker_id);
CREATE INDEX IF NOT EXISTS idx_booking_resident ON booking(resident_id);
CREATE INDEX IF NOT EXISTS idx_booking_state    ON booking(state);
CREATE INDEX IF NOT EXISTS idx_booking_event_bk ON booking_event(booking_id);
CREATE INDEX IF NOT EXISTS idx_presence_proof_bk ON presence_proof(booking_id);
