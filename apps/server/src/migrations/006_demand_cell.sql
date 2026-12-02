-- 006_demand_cell.sql: demand heatmap cells (privacy floor: show only if job_count >= 3)
CREATE TABLE IF NOT EXISTS demand_cell (
  geohash7    TEXT NOT NULL,
  trade       TEXT NOT NULL CHECK (trade IN ('plumber', 'electrician', 'carpenter')),
  job_count   INTEGER NOT NULL DEFAULT 0,
  last_job_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (geohash7, trade)
);

CREATE INDEX IF NOT EXISTS idx_demand_cell_geohash ON demand_cell(geohash7);
