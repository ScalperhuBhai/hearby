-- 010_reports.sql: user reports (freeze trusted badge pending review)
CREATE TABLE IF NOT EXISTS report (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id  UUID NOT NULL REFERENCES "user"(id),
  reported_id  UUID NOT NULL REFERENCES "user"(id),
  booking_id   UUID REFERENCES booking(id),
  reason       TEXT NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 500),
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','reviewed','dismissed')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_report_reported ON report(reported_id);
CREATE INDEX IF NOT EXISTS idx_report_status   ON report(status);
