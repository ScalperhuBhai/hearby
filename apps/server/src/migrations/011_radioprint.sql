-- 011_radioprint.sql: RadioPrint prints (hashed only) and one-time hear codes.
-- Privacy: entries hold 16-hex HMAC tokens and RSSI only. Never a BSSID, MAC, SSID, cell id or coordinate.
CREATE TABLE IF NOT EXISTS radio_print (
  user_id    UUID PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  epoch      INTEGER NOT NULL,
  entries    JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_radio_print_epoch ON radio_print(epoch);
CREATE INDEX IF NOT EXISTS idx_radio_print_created ON radio_print(created_at);

CREATE TABLE IF NOT EXISTS hear_code (
  booking_id UUID PRIMARY KEY REFERENCES booking(id) ON DELETE CASCADE,
  code_hash  TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used       BOOLEAN NOT NULL DEFAULT FALSE
);
