-- 008_booking_messages.sql: private booking chat
CREATE TABLE IF NOT EXISTS booking_message (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id     UUID NOT NULL REFERENCES booking(id) ON DELETE CASCADE,
  sender_id      UUID NOT NULL REFERENCES "user"(id),
  sender_handle  TEXT NOT NULL,
  body           TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  sent_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_booking_msg_bk ON booking_message(booking_id, sent_at DESC);
