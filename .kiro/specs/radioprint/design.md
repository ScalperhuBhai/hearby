# radioprint — design (design-first)

This spec was written design-first: this file came first, `requirements.md` (EARS) was derived from it, and `tasks.md` from both. Source of ideas: `../hearby-docs/04-RADIOPRINT.md`.

## 1. Idea
**Phones that hear the same radio sky are neighbours.** Each Android phone hears Wi-Fi routers, cell towers and Bluetooth devices. Hearby hashes those ids on the phone with a key that rotates every 15 minutes, uploads only the hashes with coarse signal weights, and the server compares prints from the same epoch. No coordinates leave the phone for this feature.

Two proof-of-presence add-ons share this spec:
- **Hear handshake** — a short near-ultrasound chirp (sound, never called radio) for browsers.
- **Presence code** — a 4-digit code, now checked by the server.

## 2. Components

```
packages/shared/src/radioprint.ts   epoch maths, SHA-256/HMAC (sync, pure TS), tokenise, similarity, level, raw-id detector
packages/shared/src/chirp.ts        MFSK encoder + Goertzel decoder (pure TS, Float32 samples)
apps/server/src/routes/radio.ts     GET /v1/radio/epoch, POST /v1/radio/print
apps/server/src/radio/*.ts          epoch key, scoring against stored prints, presence codes, hear codes
apps/server/src/migrations/011_radioprint.sql
apps/app/modules/radioprint/        local Expo module (Kotlin) + TS wrapper
apps/app/plugins/withRadioPrint.js  config plugin (permissions, uses-feature)
apps/app/src/lib/radioprint/        orchestrator: gate, collect, hash, upload (Android only)
apps/app/src/lib/hear/              Web Audio player and listener
```

### 2.1 Epoch and key
`epoch = floor(now / 15 min)`. `epochKey = HMAC-SHA256(RADIO_SECRET, "hearby-radio-epoch:" + epoch)` (hex). Same for every user in that epoch. `RADIO_SECRET` comes from env (falls back to the JWT secret, then a dev default). The key is handed out to any signed-in user; it is not a secret between users, only a salt that makes hashes unlinkable across epochs.

### 2.2 Tokens
For each heard radio: `token = HMAC-SHA256(epochKey, kind + ":" + normalisedId)` truncated to 8 bytes = **16 lowercase hex chars**. `kind` is `wifi`, `cell` or `ble`. Normalisation: lower-case, strip separators for MACs; for cells `mcc-mnc-tac-cid`. Weight from RSSI: `w = clamp((rssi + 95) / 55, 0.05, 1)`, sent as the integer RSSI (the server derives the weight) clamped to -120..0.

### 2.3 Similarity and levels
`score(A, B) = Σ min(wA, wB) / Σ max(wA, wB)` over the union of tokens (a token missing from one print has weight 0). Same epoch only.
- `≥ 0.5` → level `building` ("same building / next door")
- `0.2 … 0.5` → level `street` ("on your street")
- `< 0.2` → none

Thresholds are a starting guess to be tuned on two real phones. The API never returns scores or metres, only the level.

### 2.4 Server API
- `GET /v1/radio/epoch` (auth) → `{ epoch, epochKey, startsAt, expiresAt }`.
- `POST /v1/radio/print` (auth) body `{ epoch, entries: [{ k: 'wifi'|'cell'|'ble', h: 16-hex, rssi: int }] }`, max 64 entries, strict schema (unknown fields rejected). Rejections: `RAW_ID_REJECTED` (any `h` or any string anywhere in the body that looks like a MAC address or a cell id), `EPOCH_STALE` (epoch not current), validation errors. Stores one print per user (upsert), expires 15 minutes after upload, response never echoes tokens.
- `GET /v1/channel` — people get `radioConfirmed: boolean` and `radioLevel: 'building' | 'street' | null`. Ordering: radio neighbours first (higher score first), then GPS neighbours by distance. A radio neighbour with no GPS row in range is included (indoors case) with a coarse band from the level.
- `GET /v1/bookings/:id/presence-code` (resident only) → the 4-digit code, derived `HMAC(secret, bookingId)`.
- `GET /v1/bookings/:id/hear-code` (worker only, state on_the_way/arrived) → `{ code, expiresAt }`, a fresh random 24-bit code (6 hex chars), stored hashed, single use, valid 3 minutes.
- `POST /v1/bookings/:id/arrive-proof` `{ method, code? }`, server verified:
  - `radio`: caller's and the other party's fresh prints score `≥ 0.5`; else `NO_RADIO_MATCH`.
  - `sound`: `code` equals the live hear code (consumed on success).
  - `code`: `code` equals the 4-digit presence code.
  - Strength is set by the server: radio 1.0, sound 0.7, code 0.4 (radio > sound > code). The client cannot choose it.

### 2.5 Privacy model
- Stored: `radio_print(user_id, epoch, entries jsonb [{k,h,w}], created_at)`. Hashes only. No BSSID, MAC, SSID, cell id, coordinates.
- A purge job deletes prints older than 15 minutes; reads also filter by age and epoch.
- Honest limit: a key that every user can fetch means a determined attacker could test guessed MAC addresses against a stolen print. We say "hashed and short-lived", not "anonymous".

### 2.6 Chirp (Hear handshake)
Pure TS, `Float32Array` in and out, any sample rate ≥ 40 kHz.
- 16 tones, 18 000 Hz + 90 Hz × n (18.0 to 19.35 kHz). One tone = one hex digit.
- Symbol 100 ms, short raised-cosine edges to avoid clicks.
- Frame: preamble `0,15,0,15` + 6 hex digits (the 24-bit code) + 2 hex digits CRC-8 = 12 symbols, 1.2 s.
- Decoder: slide over the buffer in quarter-symbol steps; at each offset run a Goertzel bank over the 16 tones; require the preamble pattern then a valid CRC. Returns the 6-hex code or null.
- Web: player renders the samples into an `AudioBuffer`; listener uses `getUserMedia` (echo cancellation, noise suppression and auto gain off) into an `AnalyserNode`, polled on a timer into a ring buffer, decoded about every 600 ms.
- Fallback: 4-digit code. Range is roughly the same room. It is "sound", not radio.

### 2.7 Android native module (`RadioPrint`)
Kotlin, Expo Modules API. Functions: `scanWifi()` (WifiManager, `startScan` then `scanResults`; returns cached results when throttled), `getCells()` (`TelephonyManager.getAllCellInfo`), `scanBle(durationMs)` (BluetoothLeScanner filtered by the Hearby service UUID plus a general pass), `startAdvertising(tokenHex)` / `stopAdvertising()` (BluetoothLeAdvertiser, service data), `isSupported()`. The module returns raw ids to JS only; JS hashes with the epoch key and drops them. A TS `ScanGate` enforces 4 Wi-Fi scans per 2 minutes. Everything sits behind `EXPO_PUBLIC_RADIOPRINT` (default on) and `Platform.OS === 'android'`; web and iOS keep GPS.

Permissions: `ACCESS_FINE_LOCATION`, `NEARBY_WIFI_DEVICES`, `BLUETOOTH_SCAN`, `BLUETOOTH_ADVERTISE`, `BLUETOOTH_CONNECT` (plus `ACCESS_WIFI_STATE`, `CHANGE_WIFI_STATE`), added by a config plugin; an in-app explainer screen is shown before the system prompts. Status: code complete; **no APK built** on this machine, so nothing here is tested on a device.

### 2.8 UI
- "Radio-confirmed" badge on channel people.
- RadioPrint explainer card: "Phones that hear the same radio sky are neighbours."
- Booking screen: worker plays the chirp or types the code; resident listens (web) and sees the code. Badge text stays `N jobs · M present-verified · trust level`.
- Words: "sound handshake" for the chirp, never "radio". Never claim metres.

## 3. Testing
- shared: SHA-256/HMAC against Node crypto, similarity properties (symmetric, 1 for identical, 0 for disjoint), raw-id detector, chirp round trip property test (fast-check, with noise and random offset).
- server (PGlite): epoch endpoint, print accept/reject, raw-id rejection, expiry, ranking and flag, proof methods, privacy (no raw ids stored or returned).
- app: native wrapper with mocks (gate, hashing before upload, non-Android no-op).
