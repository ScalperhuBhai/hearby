# hearby-core — tasks

Tasks are numbered and small. Each references the requirements and design sections it implements. Complete them in order unless marked parallel-safe (§).

---

## 0. Repo scaffold

### T-01 — Monorepo skeleton
Create the workspace root `package.json` (npm workspaces: `apps/*`, `packages/*`), root `tsconfig.base.json` (strict, ESNext, NodeNext), and `.gitignore` (node_modules, dist, build, .expo, .env, .env.* — NOT .kiro). Use npm/npx throughout; never pnpm.  
**References:** structure.md § Directory layout  
**Status:** [x] Done — root package.json (workspaces), tsconfig.base.json (strict/ESNext/NodeNext), .gitignore verified

### T-02 — `packages/shared` scaffold
Create `packages/shared/package.json`, `tsconfig.json`, `src/index.ts` (barrel export), and `tests/` folder. No logic yet.  
**References:** structure.md § Directory layout  
**Status:** [x] Done — package.json (vitest + fast-check), tsconfig.json (strict, DOM lib), src/ and tests/ created

### T-03 — `apps/server` scaffold
Create `apps/server/package.json` (Node 22, TypeScript, Express, zod, pg, pino, helmet, jsonwebtoken, ws, dotenv, ioredis), `tsconfig.json`, `src/index.ts` stub (Express app + `/health` → 200), and `tests/` folder.  
**References:** structure.md § Directory layout, tech.md § Stack  
**Status:** [x] Done — full server implemented (+ only-trusted setting, past-worker out-of-range booking): migrations, auth, presence, jobs, offers, bookings, demand, earnings, reports, demo reset, /rt gateway, seed, expiry job; all 35 tests pass

### T-04 — `apps/app` scaffold
Create `apps/app/package.json` (Expo SDK 51+, React Native, expo-location), `app.json`, and `src/` folder with stub `App.tsx`.  
**References:** structure.md § Directory layout, tech.md § Stack  
**Status:** [x] Done — Expo SDK 58 + expo-router + TypeScript in apps/app; `expo export -p web` builds; vitest component tests

---

## 1. Shared — pure logic (parallel-safe with T-03 to T-07)

### T-05 — Paise branded type + commission functions
Implement `Paise` branded type, `calcCommission(price, isOutOfRange)`, and `calcPayout(price, isOutOfRange)` in `packages/shared/src/commission.ts`.  
**References:** requirements.md AC-10, AC-11; design.md § Commission pure functions; tech.md § Commission rules  
**Status:** [x] Done — implemented in money.ts (also includes Trade type, PriceBand, PRICE_BANDS, OUT_OF_RANGE_FEE_PAISE)

### T-06 — Commission property-based tests
Write fast-check property tests in `packages/shared/tests/commission.test.ts` covering all 5 properties in design.md § Correctness properties. Must pass with `vitest run`.  
**References:** requirements.md AC-10, AC-11; design.md § Correctness properties; tech.md § Commission rules  
**Depends on:** T-05  
**Status:** [x] Done — 5 property tests + unit tests in money.test.ts; all pass

### T-07 — Booking state machine
Implement `BookingState` type, `canWorkerTransition`, and `canCancel` in `packages/shared/src/states.ts`.  
**References:** requirements.md US-09–US-13, AC-06–AC-09; design.md § Booking state machine  
**Status:** [x] Done — implemented in booking.ts with full transition() function, offer wave constants, isTerminal, offerWave

### T-08 — State machine property-based tests
Write fast-check property tests in `packages/shared/tests/states.test.ts` covering all 4 properties in design.md § Correctness properties.  
**References:** design.md § Correctness properties  
**Depends on:** T-07  
**Status:** [x] Done — 6 property tests + unit tests in booking.test.ts; all 38 booking tests pass

### T-09 — Geohash helpers
Implement `encode`, `neighbours`, `decode`, and `distanceM` in `packages/shared/src/geohash.ts`. Use the standard base-32 geohash algorithm; no external geohash library.  
**References:** design.md § Geohash helpers; tech.md § "Nearby" mechanics  
**Status:** [x] Done — implemented in geo.ts; also includes toDistanceBand, roundToCell, coveringCells, decodeBBox, geohashForLocation

### T-10 — Geohash property-based tests
Write fast-check property tests in `packages/shared/tests/geohash.test.ts` covering all 4 properties in design.md § Correctness properties.  
**References:** design.md § Correctness properties  
**Depends on:** T-09  
**Status:** [x] Done — 6 property tests + unit tests in geo.test.ts; all 36 geo tests pass

### T-11 — Shared types
Define all domain types in `packages/shared/src/types.ts`: `User`, `Worker`, `Job`, `Booking`, `Offer`, `ChannelMessage`, `BookingMessage`, `DemandCell`, `DistanceBand`, `SignalLevel`, `Trade`, `WsMessageType` (all SCREAMING_SNAKE_CASE values).  
**References:** design.md § Data model, § /rt WebSocket messages  
**Status:** [x] Done — all types in types.ts; WsMessageType const object with all SCREAMING_SNAKE_CASE values; ApiResponse envelope; signalLevel helper

### T-11b — Demand map pure logic + tests
Implement demand map aggregation with privacy floor in `packages/shared/src/demand.ts`. Property-based tests in `tests/demand.test.ts`.  
**References:** requirements.md US-17–US-19, AC-12; design.md § Table: demand_cell  
**Status:** [x] Done — aggregateJobs, filterAbovePrivacyFloor, queryDemandMap, heatLevel; DEMAND_PRIVACY_FLOOR=3; 15 unit + 5 property tests all pass

### T-11c — Rotating BLE IDs + tests
Implement BLE ID derivation (HMAC-SHA256 / sync FNV-1a variant) and rotation guard in `packages/shared/src/ids.ts`. Property-based tests in `tests/ids.test.ts`.  
**References:** requirements.md US-24, AC-18; design.md § Security notes; tech.md § "Nearby" mechanics  
**Status:** [x] Done — deriveBleId (async HMAC), deriveBleIdSync (sync FNV), canRotate, currentEpoch; 11 unit + 6 property tests all pass

---

## 2. Database

### T-12 — Migrations: core tables
Write numbered SQL migrations in `apps/server/src/migrations/`:  
`001_users.sql`, `002_user_location.sql`, `003_jobs.sql`, `004_offers.sql`, `005_bookings.sql`, `006_demand_cell.sql`, `007_channel_messages.sql`, `008_booking_messages.sql`.  
Include all indexes from design.md § Data model.  
**References:** design.md § Data model  
**Status:** [x] Done — 10 migrations (001–010 including presence_proofs, booking_events, reports, demand_cell_trigger)

### T-13 — Migrations runner
Implement `apps/server/src/db/migrate.ts`: reads `.sql` files in order, runs each in a transaction, records applied migrations in a `_migration` table, skips already-applied ones. Called at server start.  
**References:** structure.md § Code conventions  
**Status:** [x] Done — PGlite-compatible (statement-by-statement, dollar-quote aware splitter)

### T-14 — pg pool + PGlite test helper
Set up `apps/server/src/db/pool.ts` (pg Pool from `DATABASE_URL`). Create `apps/server/tests/helpers/pglite.ts` that spins up a PGlite instance, runs migrations, and exposes a pg-compatible client for integration tests.  
**References:** structure.md § Testing conventions; tech.md § Testing  
**Status:** [x] Done — pool.ts auto-detects DATABASE_URL; pglite.ts test helper; testApp.ts helper

### T-15 — demand_cell trigger
Write migration `009_demand_cell_trigger.sql`: a Postgres trigger on `job` that increments `demand_cell.job_count` when `job.state` changes to `done`.  
**References:** design.md § Table: demand_cell; requirements.md AC-12  
**Status:** [x] Done — trigger + application-level fallback in bookings.ts; upserted in seed.ts

---

## 3. Auth

### T-16 — Register and login routes
Implement `POST /api/v1/auth/register` and `POST /api/v1/auth/login` with Zod validation, bcrypt password hashing, and JWT HS256 issuance. Phone stored as SHA-256 hash only. Return `{ ok, data: { token, user } }`.  
**References:** design.md § API routes; requirements.md US-22 (no phone number in responses)  
**Status:** [x] Done — register, login, dev-login (dev/test only) in routes/auth.ts

### T-17 — JWT middleware
Implement `apps/server/src/middleware/auth.ts`: verifies JWT, attaches `req.user = { id, role, trade }` to the request. Returns 401 on missing/invalid token.  
**References:** design.md § Security notes  
**Status:** [x] Done — requireAuth middleware + signToken helper

---

## 4. Channel presence

### T-18 — `/rt` WebSocket gateway — connection and auth
Set up `ws` server on `/rt` in `apps/server/src/ws/gateway.ts`. On connect, verify JWT (from `Authorization` header or `?token=` query param), load user location, register presence in Redis (`SET presence:{userId} {geohash7} EX 30`), and send initial `PRESENCE_UPDATED`.  
**References:** design.md § /rt WebSocket messages, § Redis usage; requirements.md AC-01  
**Status:** [x] Done — gateway.ts with JWT auth, presence lookup, fan-out

### T-19 — Presence join/leave fan-out
On connect: publish `PRESENCE_JOINED` to Redis channel `channel:{geohash7}`; fan out to all WebSocket connections on the same geohash. On disconnect: publish `PRESENCE_LEFT`, update member count, fan out `PRESENCE_UPDATED`.  
**References:** requirements.md AC-01, AC-02; design.md § /rt WebSocket messages  
**Status:** [x] Done — in-memory connections.ts + pub/sub fan-out; Redis adapter when REDIS_URL set

### T-20 — Presence keepalive and signal level
Handle `PING` from client: refresh `presence:{userId}` TTL. Compute signal level from member count (0 → none, 1–2 → low, 3–5 → medium, 6+ → strong) and include in `PRESENCE_UPDATED`.  
**References:** requirements.md AC-02; design.md § /rt WebSocket messages  
**Status:** [x] Done — PING handler + signalLevel from @hearby/shared

### T-21 — `GET /api/v1/channels/me`
Return current channel member count and signal level. Reads from Redis presence keys.  
**References:** design.md § API routes; requirements.md AC-01  
**Status:** [x] Done — GET /v1/channel in presence.ts

---

## 5. Jobs and offers

### T-22 — `POST /api/v1/jobs`
Validate request with Zod (trade, description 1–120 chars, schedule). Insert `job` row in state `posted`, set `expires_at = now() + 10 min`. Return job id, price band, state.  
**References:** requirements.md AC-03; design.md § API routes, § Table: job  
**Status:** [x] Done

### T-23 — Nearest-first offer fan-out
After job insert: query `user_location` for workers with matching trade in the job's geohash-7 cell and 8 neighbours, filter to ≤ 50 m by Haversine distance, insert `offer` rows, publish `JOB_OFFERED` to each worker over `/rt`. Set job state `offered`.  
**References:** requirements.md AC-04; design.md § /rt WebSocket messages, § Table: offer; tech.md § "Nearby" mechanics  
**Status:** [x] Done — dispatchOffers() in jobs.ts

### T-24 — Offer expiry + second wave
Use a setInterval (or Redis keyspace notification) to check expired jobs every 30 seconds. If a job is `offered` and `expires_at` is past 2 min, send second-wave `JOB_OFFERED` to workers 50–150 m away. If `expires_at` is past 10 min with no accept, set state `expired`, send `BOOKING_EXPIRED` over `/rt` to resident.  
**References:** requirements.md AC-04, AC-09; design.md § Table: job  
**Status:** [x] Done — jobs/expiry.ts with setInterval

### T-25 — `POST /api/v1/jobs/:id/accept`
Inside a serialised DB transaction (`SELECT … FOR UPDATE` on the job row): if state is `offered`, create `booking` row, set job + booking state to `accepted`, record `worker_lat_at_accept`, record `accepted_at`. Return 409 if already accepted. Publish `BOOKING_UPDATED` (state: `accepted`) to resident; include resident's exact address in the worker's copy.  
**References:** requirements.md AC-05, AC-17; design.md § API routes, § /rt WebSocket messages  
**Status:** [x] Done — POST /v1/offers/:id/accept in offersRouter

---

## 6. Booking lifecycle

### T-26 — `POST /api/v1/bookings/:id/transition`
Worker advances state: `accepted → on_the_way → arrived → done`. Use `canWorkerTransition` from `packages/shared`. Reject non-owner or invalid transition with 422. Record timestamp for each state. Publish `BOOKING_UPDATED` over `/rt`.  
**References:** requirements.md AC-06; design.md § API routes, § Booking state machine  
**Status:** [x] Done — POST /v1/bookings/:id/events; proof-of-presence required for 'arrived'

### T-27 — Cancellation
Either party calls `POST /api/v1/bookings/:id/transition` with `{ action: 'cancel' }`. Use `canCancel` from `packages/shared`. Record `cancelled_at` and `cancelled_by`. Publish `BOOKING_UPDATED` with state `cancelled`.  
**References:** requirements.md AC-08; design.md § Booking state machine  
**Status:** [x] Done

### T-28 — `POST /api/v1/bookings/:id/rate`
Resident submits rating 1–5 (Zod: integer, min 1, max 5). Calculate commission and payout using `calcCommission`/`calcPayout` from `packages/shared`. Store on booking. Update `user.rating_sum` and `user.rating_count`. Set state `rated`. Return commission in response.  
**References:** requirements.md AC-07, AC-10, AC-11; design.md § API routes  
**Status:** [x] Done — requires proof of presence

---

## 7. Demand map

### T-29 — `GET /api/v1/map`
Accept query params: `lat`, `lng`, `trade`. Encode to geohash-7, fetch the cell and 8 neighbours. Return cells from `demand_cell` where `job_count ≥ 3` and trade matches. Never return exact coordinates or user identifiers.  
**References:** requirements.md AC-12; design.md § API routes, § Table: demand_cell  
**Status:** [x] Done — GET /v1/demand

### T-30 — Out-of-range job posting
When a resident posts a job from the demand map (request body includes `is_out_of_range: true`), set `job.is_out_of_range = true` and `booking.is_out_of_range = true`. The 15% commission rate is applied automatically via `calcCommission`.  
**References:** requirements.md AC-13; design.md § Commission pure functions  
**Status:** [x] Done — POST /v1/jobs with is_out_of_range; POST /v1/jobs/:id/out-of-range

---

## 8. Chat

### T-31 — Channel chat over `/rt`
Handle `CHANNEL_MSG` from client: validate body (1–500 chars), insert `channel_message` row, publish to Redis `channel:{geohash7}`, fan out `CHANNEL_MSG` to all channel members. Never include sender's phone or coordinates.  
**References:** requirements.md AC-14; design.md § /rt WebSocket messages

### T-32 — `GET /api/v1/channels/me/messages`
Return last 50 channel messages for the caller's current geohash-7 cell, ordered by `sent_at DESC`. Include sender handle and timestamp only.  
**References:** requirements.md AC-14; design.md § API routes

### T-33 — Booking chat over `/rt`
Handle `BOOKING_MSG` from client: verify sender is a party to the booking (resident or worker). Insert `booking_message` row. Deliver to the other party only. Send `MSG_REJECTED` if sender is not a party.  
**References:** requirements.md AC-15; design.md § /rt WebSocket messages

---

## 9. Privacy

### T-34 — Distance band helper
Implement `toDistanceBand(metres: number): DistanceBand` in `packages/shared/src/geohash.ts`. Bands: `<10 m`, `~20 m`, `~40 m`, `~80 m`, `~150 m` (round up to next band). Used in all channel/worker list responses.  
**References:** requirements.md AC-16; design.md § Geohash helpers

### T-35 — Strip exact coordinates from all list responses
Audit every route handler that returns user or worker data. Replace `lat`/`lng` with `distanceBand`. Add an integration test using PGlite that asserts no `lat`, `lng`, or `phone` field appears in list/channel responses.  
**References:** requirements.md AC-16, AC-22; design.md § Security notes

### T-36 — BLE ID rotation
Implement `POST /api/v1/ble/rotate`: generate new HMAC-SHA256 BLE ID, update `user_location.ble_id` and `ble_issued_at`, return new ID. Reject rotate requests within 14 minutes of last issue. Implement `POST /api/v1/ble/neighbours`: accept array of heard BLE IDs, resolve to user IDs server-side, record confirmed neighbours in Redis for presence enhancement.  
**References:** requirements.md AC-18, AC-24; design.md § Security notes; tech.md § "Nearby" mechanics

---

## 10. Expo app screens

### T-37 — Channel screen
Show channel name (geohash-7 label), member count, signal-meter component (0/low/medium/strong), and scrollable channel chat. Connect to `/rt` on mount; disconnect on unmount.  
**References:** requirements.md US-01–US-03, US-20; design.md § Architecture  
**Status:** [x] Done — Tune screen (`app/tune.tsx`) + channel chat (`app/chat.tsx`): dial, signal meter, ribbon, /rt connection via session provider

### T-38 — Post job sheet
Bottom sheet with trade picker (plumber / electrician / carpenter), one-line description input (120-char limit), schedule picker (now / time), price band preview (fetched before submit), and Submit button. Posts to `POST /api/v1/jobs`.  
**References:** requirements.md US-04, US-05, AC-03  
**Status:** [x] Done — Call screen (`app/call.tsx`): trade tiles, 120-char problem, now/later, price band preview, ripple on send

### T-39 — Booking screen (resident)
Live booking status (state label + timestamp), worker handle + distance band, booking chat, and Cancel button (until `on_the_way`). Subscribes to `BOOKING_UPDATED` over `/rt`.  
**References:** requirements.md US-09, US-12, US-21; design.md § /rt WebSocket messages  
**Status:** [x] Done — `app/booking/[id].tsx`: floating step cards, trust card, Share / SOS 112 / Report, booking chat, cancel while accepted

### T-40 — Booking screen (worker)
Incoming offer card (`JOB_OFFERED`): trade, description, distance band, price. Accept button. After accept: state advance buttons (On my way → Arrived → Done). Booking chat. Subscribes to `/rt`.  
**References:** requirements.md US-06–US-10, US-21; design.md § /rt WebSocket messages  
**Status:** [x] Done — `app/offers.tsx` (dark cascade, accept + ETA) and worker actions in the booking screen incl. 4-digit presence code on arrival

### T-41 — Rate screen
Shown to resident when booking reaches `done`. Star rating input (1–5). Submit posts to `POST /api/v1/bookings/:id/rate`. Shows confirmed commission to worker.  
**References:** requirements.md US-11, AC-07  
**Status:** [x] Done — Rating card in the booking screen (stars, Present-verified tick, commission shown)

### T-42 — Demand map screen
Map view (react-native-maps or Expo MapView) showing demand cells as heat tiles. Tapping a cell shows trade + job_count label. "Book out of range" button opens the Post job sheet with `is_out_of_range: true`.  
**References:** requirements.md US-17–US-19, AC-12, AC-13  
**Status:** [x] Done — `app/range.tsx`: corridor fade + strip of nearby-jobs cells (demand map, 3-job floor from server) + out-of-range booking at 15%. Heat tiles instead of a map view

---

## 11. Integration tests

### T-43 — Commission integration test
Using PGlite: insert a job, accept it, complete it, verify `commission_paise + worker_payout_paise = price_paise` in the DB row. Run for both in-range and out-of-range.  
**References:** requirements.md AC-10, AC-11

### T-44 — Single-accept race test
Using PGlite: simulate two concurrent `POST /api/v1/jobs/:id/accept` calls on the same job. Assert exactly one returns 200 and the other returns 409. Assert `booking` table has exactly one row for the job.  
**References:** requirements.md AC-05, AC-07

### T-45 — Privacy audit integration test
Using PGlite: call every list/channel endpoint and assert no response body contains `lat`, `lng`, `phone`, or `phone_hash`.  
**References:** requirements.md AC-16, AC-22; design.md § Security notes

### T-46 — Demand map privacy floor test
Using PGlite: insert 2 completed jobs in a cell, assert `GET /api/v1/map` does not return that cell. Insert a 3rd, assert it now appears.  
**References:** requirements.md AC-12, US-18

---

## 12. Final checks

### T-47 — Run check.sh and fix all FAILs ✓
Run `bash ../hearby-docs/check.sh .` from the repo root. Fix every FAIL. WARNs for app URL, video URL, and GitHub remote are acceptable until deployment.  
**References:** kiroween-rules.md § §4 Repo and .kiro; §4 Submission materials  
**Status:** [x] Done — 14 PASS · 2 WARN (GitHub remote + uncommitted) · 0 FAIL

### T-48 — README completeness pass ✓
Ensure README covers: what Hearby is, the CB-radio resurrection story, features list (built/planned), setup steps, run steps, demo link (placeholder until deployed), "How we used Kiro" section, "Pre-existing code: none". Must satisfy `check.sh` README checks.  
**References:** kiroween-rules.md § §4 Submission materials; design.md  
**Status:** [x] Done — all check.sh README checks pass; "Pre-existing code: none" section present

### T-49 — KIRO.md completeness pass ✓
Fill in all 8 headings in KIRO.md with concrete examples from the actual build. This is the write-up judges score for Technological Implementation.  
**References:** kiroween-rules.md § §4 KIRO.md write-up  
**Status:** [x] Done — all 8 headings written with concrete examples (Kiro apps, agents, hooks, spec, steering, MCP, PBT, powers)

---

## 13. P4 app additions

### T-50 — Onboarding, session and demo mode
Onboarding coverflow (resident / worker), join + log in, "Demo neighbourhood" button (demo resident + demo worker, `?as=worker` second tab, header role switch, reset). Session provider posts presence and opens `/rt`.  
**Status:** [x] Done

### T-51 — Worker earnings and settings
`app/earnings.tsx` (payout + commission cards, pager) and `app/settings.tsx` ("Only trusted workers" toggle).  
**Status:** [x] Done

### T-52 — Server support for the app
CORS for the web build, `residentHandle`/`workerJobs` on booking detail, trust fields on channel people, demo keep-alive for seeded presence.  
**Status:** [x] Done

### T-53 — App tests
vitest tests for format helpers and key components (ribbon trust line, signal meter, primary button).  
**Status:** [x] Done

### T-60 — Landing page
`apps/landing`: static `index.html` + `landing.css` + `landing.js`, no framework, no image files. Sticky header, hero with CSS 3D tile cylinder, CB-radio story, 4 steps, residents/workers, privacy, demand map, proposed business model, Built with Kiro, FAQ, footer. Reduced-motion flattens all transforms; a pause button stops motion. Checked at 360 and 1440 px layouts via CSS breakpoints; served on 127.0.0.1:47102 (200s, anchors resolve).  
**Status:** [x] Done

---

## 14. P6 integration

### T-70 — Single-origin serving and root scripts
`apps/server` serves `apps/landing` at `/`, the Expo web export at `/app/` (SPA fallback), API at `/v1`, WebSocket at `/rt`. Root scripts `npm run build` (shared, server, web export, copy landing → `apps/server/public`), `npm start` (PORT, default 47100), `npm run demo` (seed + start). `PGLITE_DIR` selects the PGlite directory.  
**Status:** [x] Done

### T-71 — End-to-end smoke test
`scripts/smoke.mjs` (`npm run smoke`): fresh PGlite, server on 127.0.0.1:47103, resident + worker over HTTP and `/rt`: tune in, channel chat, call channel, offer over `/rt`, accept (and 409 on second), booking chat, states with proof, rate, commission 10%, earnings, demand floor, out-of-range 15% booking, access checks. PASS/FAIL per step, non-zero exit on failure.  
**Status:** [x] Done

### T-72 — Fresh-clone README check and deploy docs
README setup verified from a fresh clone (install, build, demo, smoke). `deploy/` has a pm2 ecosystem file, an nginx site with WebSocket upgrade for `/rt`, and DEPLOY.md for EC2 behind an ALB (not deployed).  
**Status:** [x] Done

---

## 15. P7 RadioPrint

### T-80 — RadioPrint, Hear handshake and server-verified proof of presence
Spec in `.kiro/specs/radioprint/` (design, requirements, tasks). Shared `radioprint.ts` and `chirp.ts`, server routes `/v1/radio/*`, `presence-code`, `hear-code`, verified `arrive-proof`, channel ranking with `radioConfirmed`, Kotlin Expo module (not built), web chirp player/listener, UI badge and explainer.  
**Status:** [x] Done (Android module: code complete, APK build pending)

---

## 16. P8 Polish

### T-90 — UI polish pass
Quiet-channel empty state and polite loading text on Tune, 44 px minimum touch targets for pills. Screens re-checked against steering `design.md` (360 px and 1440 px layouts use the same `Screen` max-width column).  
**Status:** [x] Done (no full manual browser pass yet)

### T-91 — Custom agent, MCP config and KIRO.md
`.kiro/agents/rules-checker.json`, `.kiro/settings/mcp.json` (filesystem server for `.kiro` and `docs`), KIRO.md rewritten to cover all 8 topics truthfully (Kiro CLI only; later phases by another agent; no powers).  
**Status:** [x] Done

### T-92 — Final rules check
`check.sh` run; owner items listed in `~/work/hearby-run/notes/OWNER-TODO.md`.  
**Status:** [x] Done
