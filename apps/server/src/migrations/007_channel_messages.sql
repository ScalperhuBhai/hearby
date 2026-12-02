-- 007_channel_messages.sql: channel-wide chat
CREATE TABLE IF NOT EXISTS channel_message (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  geohash7       TEXT NOT NULL,
  sender_id      UUID NOT NULL REFERENCES "user"(id),
  sender_handle  TEXT NOT NULL,
  body           TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  sent_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_channel_msg_geohash ON channel_message(geohash7, sent_at DESC);
