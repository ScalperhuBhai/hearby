-- 002_presence.sql: user location and presence (privacy-first)
CREATE TABLE IF NOT EXISTS presence (
  user_id       UUID PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  geohash7      TEXT NOT NULL,            -- geohash precision-7 cell (~150 m)
  lat           DOUBLE PRECISION NOT NULL, -- exact coords; NEVER returned to other users
  lng           DOUBLE PRECISION NOT NULL,
  ble_id        TEXT,                     -- current rotating BLE ID (hashed)
  ble_issued_at TIMESTAMPTZ,
  last_seen     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index on geohash7 for nearby queries (tech.md § "Nearby" mechanics)
CREATE INDEX IF NOT EXISTS idx_presence_geohash7 ON presence(geohash7);
CREATE INDEX IF NOT EXISTS idx_presence_last_seen ON presence(last_seen);
