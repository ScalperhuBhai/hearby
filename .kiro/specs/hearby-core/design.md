# hearby-core — design

## Architecture

```
┌─────────────────────────────────────────────────────┐
│  Expo app (apps/app)                                 │
│  React Native + web build                            │
│  ┌──────────┐  ┌──────────┐  ┌────────────────────┐ │
│  │ Channel  │  │ Booking  │  │ Demand map         │ │
│  │ screen   │  │ screen   │  │ screen             │ │
│  └────┬─────┘  └────┬─────┘  └─────────┬──────────┘ │
│       │              │                  │             │
│  REST /api/v1   WebSocket /rt      REST /api/v1      │
└───────┼──────────────┼──────────────────┼────────────┘
        │              │                  │
┌───────▼──────────────▼──────────────────▼────────────┐
│  Express server (apps/server)                         │
│  ┌─────────────┐  ┌──────────────────────────────┐   │
│  │ REST routes │  │ /rt WebSocket gateway        │   │
│  │ /api/v1/    │  │ (ws library)                 │   │
│  │  auth       │  │  presence fan-out via Redis  │   │
│  │  jobs       │  │  CHANNEL_MSG, BOOKING_MSG    │   │
│  │  bookings   │  │  JOB_OFFERED, BOOKING_UPDATED│   │
│  │  workers    │  │  PRESENCE_JOINED/UPDATED     │   │
│  │  channels   │  │  BOOKING_EXPIRED             │   │
│  │  map        │  └──────────────────────────────┘   │
│  └──────┬──────┘                                      │
│         │                                             │
│  ┌──────▼──────┐  ┌──────────┐                       │
│  │  pg pool    │  │  Redis   │                        │
│  │  Postgres16 │  │  pub-sub │                        │
│  └─────────────┘  └──────────┘                       │
└───────────────────────────────────────────────────────┘
```

## Data model

### Table: `user`
```sql
id            uuid PRIMARY KEY DEFAULT gen_random_uuid()
handle        text NOT NULL UNIQUE
phone_hash    text NOT NULL           -- SHA-256(e164); never the raw number
role          text NOT NULL           -- 'resident' | 'worker' | 'both'
trade         text                    -- 'plumber' | 'electrician' | 'carpenter' | NULL
rating_sum    integer NOT NULL DEFAULT 0
rating_count  integer NOT NULL DEFAULT 0
created_at    timestamptz NOT NULL DEFAULT now()
```

### Table: `user_location`
```sql
user_id       uuid PRIMARY KEY REFERENCES "user"(id)
lat           double precision NOT NULL
lng           double precision NOT NULL
geohash7      char(7) NOT NULL        -- indexed
ble_id        uuid NOT NULL           -- current rotating ID
ble_issued_at timestamptz NOT NULL
updated_at    timestamptz NOT NULL DEFAULT now()

INDEX user_location_geohash7_idx ON user_location (geohash7)
```

### Table: `job`
```sql
id            uuid PRIMARY KEY DEFAULT gen_random_uuid()
resident_id   uuid NOT NULL REFERENCES "user"(id)
trade         text NOT NULL
description   text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 120)
schedule      timestamptz NOT NULL    -- job start time (now or future)
lat           double precision NOT NULL
lng           double precision NOT NULL
geohash7      char(7) NOT NULL
min_paise     integer NOT NULL CHECK (min_paise > 0)
max_paise     integer NOT NULL CHECK (max_paise >= min_paise)
state         text NOT NULL DEFAULT 'posted'
  -- posted | offered | accepted | on_the_way | arrived | done | rated | cancelled | expired
is_out_of_range boolean NOT NULL DEFAULT false
expires_at    timestamptz NOT NULL    -- created_at + 10 min
created_at    timestamptz NOT NULL DEFAULT now()

INDEX job_geohash7_state_idx ON job (geohash7, state)
```

### Table: `offer`
```sql
id            uuid PRIMARY KEY DEFAULT gen_random_uuid()
job_id        uuid NOT NULL REFERENCES job(id)
worker_id     uuid NOT NULL REFERENCES "user"(id)
distance_m    integer NOT NULL
sent_at       timestamptz NOT NULL DEFAULT now()
accepted_at   timestamptz
UNIQUE (job_id, worker_id)
```

### Table: `booking`
```sql
id            uuid PRIMARY KEY DEFAULT gen_random_uuid()
job_id        uuid NOT NULL UNIQUE REFERENCES job(id)
worker_id     uuid NOT NULL REFERENCES "user"(id)
price_paise   integer NOT NULL CHECK (price_paise > 0)
commission_paise integer             -- set at done
worker_payout_paise integer          -- set at done
is_out_of_range boolean NOT NULL DEFAULT false
worker_lat_at_accept double precision
worker_lng_at_accept double precision
state         text NOT NULL          -- mirrors job.state from accepted onward
rating        integer CHECK (rating BETWEEN 1 AND 5)
accepted_at   timestamptz
on_the_way_at timestamptz
arrived_at    timestamptz
done_at       timestamptz
rated_at      timestamptz
cancelled_at  timestamptz
cancelled_by  text                   -- 'resident' | 'worker'
created_at    timestamptz NOT NULL DEFAULT now()
```

### Table: `demand_cell`
```sql
geohash7      char(7) NOT NULL
trade         text NOT NULL
job_count     integer NOT NULL DEFAULT 0
last_job_at   timestamptz NOT NULL
PRIMARY KEY (geohash7, trade)
```
Updated by a trigger on `job` when state transitions to `done`.

### Table: `channel_message`
```sql
id            uuid PRIMARY KEY DEFAULT gen_random_uuid()
geohash7      char(7) NOT NULL
sender_id     uuid NOT NULL REFERENCES "user"(id)
body          text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500)
sent_at       timestamptz NOT NULL DEFAULT now()

INDEX channel_message_geohash7_idx ON channel_message (geohash7, sent_at DESC)
```

### Table: `booking_message`
```sql
id            uuid PRIMARY KEY DEFAULT gen_random_uuid()
booking_id    uuid NOT NULL REFERENCES booking(id)
sender_id     uuid NOT NULL REFERENCES "user"(id)
body          text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500)
sent_at       timestamptz NOT NULL DEFAULT now()
```

## API routes (`/api/v1`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/auth/register` | — | Register; returns JWT |
| POST | `/auth/login` | — | Login; returns JWT |
| GET | `/channels/me` | JWT | Current channel: member count + signal level |
| GET | `/channels/me/messages` | JWT | Last 50 channel messages |
| POST | `/jobs` | JWT (resident) | Post a job; returns job + price band |
| GET | `/jobs/:id` | JWT | Get job + booking if any |
| POST | `/jobs/:id/accept` | JWT (worker) | Accept offer; 409 if already taken |
| POST | `/bookings/:id/transition` | JWT | Advance state (worker) or cancel (either) |
| POST | `/bookings/:id/rate` | JWT (resident) | Rate 1–5; sets state to `rated` |
| GET | `/map` | JWT | Demand map: cells with job_count ≥ 3 for a trade near a location |
| POST | `/ble/neighbours` | JWT | Report heard BLE IDs; server confirms neighbours |
| POST | `/ble/rotate` | JWT | Request new rotating BLE ID |

All request bodies validated with Zod. All responses include `{ ok: true, data: ... }` or `{ ok: false, error: { code, message } }`.

## `/rt` WebSocket messages

Connection: `GET /rt` with `Authorization: Bearer <jwt>` header (or `?token=` query param for browser clients).

### Server → client

| Type | Payload | Trigger |
|------|---------|---------|
| `PRESENCE_JOINED` | `{ userId, handle, role, distanceBand }` | User joins channel |
| `PRESENCE_UPDATED` | `{ memberCount, signalLevel }` | Any join/leave |
| `PRESENCE_LEFT` | `{ userId }` | User leaves channel |
| `JOB_OFFERED` | `{ jobId, trade, description, distanceBand, priceMin, priceMax, expiresAt }` | Job posted, wave sent |
| `BOOKING_UPDATED` | `{ bookingId, state, ...stateFields }` | Any booking state change; includes `address` only on `accepted` to worker |
| `BOOKING_EXPIRED` | `{ jobId }` | Job expires with no accept |
| `CHANNEL_MSG` | `{ id, senderHandle, body, sentAt }` | Channel chat message |
| `BOOKING_MSG` | `{ id, bookingId, senderHandle, body, sentAt }` | Booking chat message |
| `MSG_REJECTED` | `{ code, message }` | Unauthorised booking message |
| `ERROR` | `{ code, message }` | Protocol or auth error |

### Client → server

| Type | Payload | Description |
|------|---------|-------------|
| `PING` | — | Keepalive |
| `CHANNEL_MSG` | `{ body }` | Send channel chat message |
| `BOOKING_MSG` | `{ bookingId, body }` | Send booking chat message |

All other actions use REST (job posting, state transitions, rating).

## Commission pure functions (`packages/shared/src/commission.ts`)

```typescript
type Paise = number & { readonly __brand: 'Paise' };

function calcCommission(pricePaise: Paise, isOutOfRange: boolean): Paise {
  const rate = isOutOfRange ? 15 : 10;
  return Math.round(pricePaise * rate / 100) as Paise;
}

function calcPayout(pricePaise: Paise, isOutOfRange: boolean): Paise {
  return (pricePaise - calcCommission(pricePaise, isOutOfRange)) as Paise;
}
```

## Booking state machine (`packages/shared/src/states.ts`)

```typescript
type BookingState =
  | 'posted' | 'offered' | 'accepted' | 'on_the_way'
  | 'arrived' | 'done' | 'rated' | 'cancelled' | 'expired';

const WORKER_TRANSITIONS: Record<BookingState, BookingState | null> = {
  accepted: 'on_the_way',
  on_the_way: 'arrived',
  arrived: 'done',
  done: null,          // resident rates to reach 'rated'
  posted: null, offered: null, rated: null, cancelled: null, expired: null,
};

const CANCELLABLE: Set<BookingState> = new Set(['posted', 'offered', 'accepted']);

function canWorkerTransition(from: BookingState): BookingState | null {
  return WORKER_TRANSITIONS[from] ?? null;
}

function canCancel(state: BookingState): boolean {
  return CANCELLABLE.has(state);
}
```

## Geohash helpers (`packages/shared/src/geohash.ts`)

- `encode(lat, lng, precision): string` — encode to geohash of given precision (default 7)
- `neighbours(hash): string[]` — returns the 8 adjacent cells (for "within 50 m" query covering the cell + neighbours)
- `decode(hash): { lat: number; lng: number }` — decode to centre point
- `distanceM(a: { lat, lng }, b: { lat, lng }): number` — Haversine distance in metres

## Correctness properties for property-based tests

### Commission properties (fast-check, `packages/shared/tests/commission.test.ts`)
1. `commission ≥ 0` for all valid prices
2. `payout + commission = price` exactly (no paise lost or gained)
3. `commission_out_of_range ≥ commission_in_range` for the same price
4. `commission` is always an integer (no fractional paise)
5. For price = 0, commission = 0 (boundary)

### Geohash neighbour properties (`packages/shared/tests/geohash.test.ts`)
1. `neighbours(h)` always returns exactly 8 distinct hashes
2. No hash in `neighbours(h)` equals `h` itself
3. `h` appears in `neighbours(neighbours(h)[i])` for every neighbour (symmetric adjacency)
4. `encode(decode(h).lat, decode(h).lng, 7)` = `h` (round-trip)

### Booking state machine properties (`packages/shared/tests/states.test.ts`)
1. Worker transitions only advance along the defined path; no skips
2. `canCancel` returns true only for `posted`, `offered`, `accepted`
3. Terminal states (`done`, `rated`, `cancelled`, `expired`) have no worker transition
4. No state can transition to itself

## Redis usage

- **Channel presence:** `SET presence:{userId} {geohash7} EX 30` (refreshed on each `/rt` ping). `SMEMBERS channel:{geohash7}` to fan out.
- **Gateway pub-sub:** each server instance subscribes to `channel:{geohash7}` and `booking:{bookingId}` Redis channels; publishes there when a REST action needs to reach a WebSocket client on another instance.
- **Rate limiting:** `INCR ratelimit:{userId}:{minute}` with 1-minute TTL; reject at > 60 messages/min.

## Security notes

- JWT HS256, `JWT_SECRET` min 32 chars, 24 h expiry.
- Phone number stored only as SHA-256 hash; never returned in any API response.
- Exact coordinates stored server-side; never returned in list/channel endpoints; returned only in booking after accept (resident's address to worker).
- BLE IDs are HMAC-SHA256(userId + window, server secret), rotated every 15 min; server can reverse-map but clients cannot.
- All inputs validated with Zod at the route layer before reaching the DB.
- SQL queries use parameterised `pg` queries; no string interpolation.
