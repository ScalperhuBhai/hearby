# Hearby

**Hearby finds the nearest trusted plumber, electrician, or carpenter within 50 metres of your door — and gets them to you in minutes.**

Built for the [Kiroween 2026 Hackathon](https://kiroween.devpost.com) — category: **Resurrection**.

**Try it now:** https://vixitai.com/hearby/app/ → **Get me in** → allow location (or **use the demo street**). You land in your own private demo street (12 neighbours, 6 workers). Tap the nearest plumber, describe the job and send: if you don't open a worker tab, a demo worker answers by itself within about 14 seconds, so one tab is enough. To play the worker yourself, open a second tab with `?as=worker`. Free, no sign-up, works on a phone or a laptop.
Run it yourself in one command: `docker compose up --build`, then open http://localhost:47100/.

---

## The CB-radio resurrection story

Before WhatsApp groups, neighbourhoods had **CB radio**: a local channel where anyone in range could call out "anyone got a ladder?" and someone nearby answered. It died because range was random, anyone could listen in, and you never knew who was on the other end.

Hearby brings back **the local channel**, rebuilt with today's tech:

| Old CB radio | Hearby |
|---|---|
| Range set by antenna and luck | Your location puts you on a channel with everyone within ~50 m (radio matching on Android is designed, not built) |
| Anyone could listen in | You see "@rajan_plumber, 40 m away" and a trust line, never a phone number or an address; neighbours show as anonymous "?" |
| A "handle" like *Rubber Duck* | A handle plus a verified badge and ratings |
| "Breaker breaker, anyone near Sector 9?" | **Call the channel**: post a quick job to everyone in range |
| No memory | **The demand map** remembers who helped where |

---

## Features

### Built
- **First-visit intro** — three bold screens (your street's live channel; call the channel; see who's near your door), then straight into your demo street. Art rendered on our own GPU with SDXL 1.0 ([docs/ART.md](docs/ART.md))
- **Dashboard web app** — a sidebar app at laptop size (top bar and bottom tabs on phones): channel tag and signal meter, stat cards, panels. Design system in `.kiro/steering/design.md`, spec `.kiro/specs/ui-dashboard`
- **Overview map** — your street with you in the middle and the 50 m channel ring: workers as bubbles at their distance band (nearest highlighted), neighbours as anonymous "?" squares, the channel numbers on the map, and one "Call N workers" button. Positions are decorative, so nobody can be located
- **Workers** — workers near you as cards (initials portrait in the trade colour, distance band, jobs done, present-verified, rating) with Call / Chat / Save, sorted Nearest / Most trusted / Top rated; **My workers** grid: worked for you, saved, on the channel now. No faces or numbers are ever shown
- **Tune in** — a centre-screen location prompt in the CB style (allow location, or use the demo street). With location on, your own live GPS position shows on the map (pin, accuracy ring, LIVE GPS chip); everyone else stays a distance band. Zoom in and out, and every map element is clickable
- **Demo autopilot** — in a demo street, if nobody plays the worker tab within about 14 s, another demo worker of that trade answers through the public API (accept → on my way → arrival proven with the code → done), labelled "Demo worker · answers by itself". Real accounts are never auto-answered; `DEMO_AUTOPILOT=0` turns it off
- **Call the channel** — trade picker with how many are in range, one-line problem (120 chars), now/later, price band, who will hear the call; then a full-colour calling screen with the workers being called placed by distance, and Cancel
- **Nearest-first offers** — worker inbox with offers waiting, today's pay, present-verified jobs and rating; first accept wins; ETA after accept
- **Booking flow** — accepted → on the way → arrived (proof of presence) → done → rate, as a progress bar with one action per step, the arrival code, the money split and the booking chat
- **Hear handshake (sound, not radio)** — on arrival the worker's browser plays a short near-ultrasound chirp (about 18–19.5 kHz) carrying a one-time code; the resident's browser listens through the microphone and the server verifies the code. Fallback: a 4-digit code the resident reads out. Proof methods are recorded as radio > sound > code and verified on the server. The chirp encoder/decoder has a fast-check round-trip property test. Not yet tried between two real phones in a room, so range and speaker quality are untested
- **Commission** — 10% in-range, 15% out-of-range, integer paise, from `packages/shared`
- **Out of range + demand map** — jobs done nearby by block (3-job privacy floor), workers of that trade on the channel, out-of-range booking at 15% with the price split
- **Channel chat and booking chat** — over the `/rt` WebSocket
- **Trust and safety UI** — "N jobs · M present-verified · trust level", Present-verified tick on ratings, Share live booking, SOS with the 112 helpline, Report, "Only trusted workers" setting
- **RadioPrint server and UI** — `GET /v1/radio/epoch`, `POST /v1/radio/print` (hashed prints only; raw router or tower ids are rejected), prints expire after 15 minutes, channel lists radio neighbours first with a "Radio-confirmed" badge (needs prints from the Android build, so the web demo never shows it). Tested with PGlite incl. privacy tests. Thresholds are a starting guess, not tuned on real phones
- **Earnings** — payout, what customers paid and Hearby's commission (today / all time), paid jobs, progress to the trusted level
- **Demo neighbourhood** — one button gives each visitor a **private** street (12 neighbours, 6 workers and their job history) and logs in its demo resident and demo worker, so you can play both sides (two tabs, or the role switch in the header). Visitors never see each other's jobs; a demo street is deleted after 24 hours
- **Platform: the web.** Expo web build (`apps/app`), any phone or laptop browser; location from the browser with a fallback to the demo location. There is no Android or iOS app in this entry

The app UI is typechecked, exports for web and has component tests. The whole booking story (call → offer → accept → on the way → arrival code → done → rating → earnings) is replayed in a real browser, two tabs, against the Docker image and against the live URL before every release.

### Not built (roadmap)
- **RadioPrint on Android** — **not built as an app.** A local Expo module in Kotlin (Wi-Fi scan with the 4-per-2-minutes limit, cell info, Bluetooth LE scan and advertising of a rotating ID), a config plugin for the permissions, hashing in JS before upload, behind a feature flag. The JS side is unit-tested with mocks; the Kotlin has not been compiled or run on a device. Web and iOS keep GPS
- **RadioPrint proof of presence (radio)** — the server side is built and tested; it needs the Android build above to produce prints from real phones
- **Hearby Node (LoRa mesh)** — roadmap only

Not in the demo (planned for later): real UPI payments, worker ID verification, Android and iOS apps, more trades, push notifications, scheduled jobs, disputes.

---

## Pre-existing code: none

This project was created from scratch after 30 October 2026, 9:00 am PT, for the Kiroween 2026 hackathon. No pre-existing code was incorporated. Standard open-source frameworks and libraries (Expo, Express, etc.) are used under their own licences.

---

## Setup

### Option A — Docker (one command, recommended for judges)

**Prerequisites:** Docker with Compose v2.

```bash
git clone https://github.com/ScalperhuBhai/hearby.git
cd hearby
docker compose up --build        # first build takes a few minutes
```

Open **http://localhost:47100/** → **Open the app** → **Get me in** (you land in your own private demo street). For the worker side, open a second tab with `?as=worker` (the demo panel has an **Open worker tab** button), or use the role switch in the header.

The container is the same build that runs at https://vixitai.com/hearby/: production mode, a JWT secret generated on first start and kept in the `hearby-data` volume, PGlite in that volume, migrations at start-up, health check on `/healthz`. Port: `HEARBY_PORT=8080 docker compose up --build` to use another one. Stop with `docker compose down` (add `-v` to delete the data).

### Option B — Node

**Prerequisites:** Node 22 and npm 10+. Nothing else: with no `DATABASE_URL` / `REDIS_URL` set, the server uses in-process Postgres (PGlite) and in-memory realtime.

```bash
# 1. Clone
git clone https://github.com/ScalperhuBhai/hearby.git
cd hearby

# 2. Install dependencies
npm install

# 3. Build (shared package, server, web export of the app, landing page)
npm run build

# 4. Seed the demo neighbourhood and start everything on one origin
npm run demo
```

Then open **http://127.0.0.1:47100/** (landing page) and press **Open the app**, or go straight to **http://127.0.0.1:47100/app/** and press **Get me in** to play both sides (open a second tab with `?as=worker`, or use the role switch in the header). One server serves the landing page at `/`, the web app at `/app/`, the API at `/v1` and the WebSocket at `/rt`.

| Command | What it does |
|---|---|
| `npm run build` | Builds shared + server, exports the Expo web app, copies the landing page into `apps/server/public` |
| `npm start` | Production-style start. `PORT` env, default 47100, binds `127.0.0.1` (`HOST` to change). |
| `npm run demo` | `npm run seed` then `npm start` (not production mode, so demo reset and keep-alive are on) |
| `npm run smoke` | End-to-end check: starts a throwaway server on port 47103 and plays the whole booking story over HTTP + WebSocket |
| `npm test` | All unit, property-based and integration tests |

Optional configuration (see `apps/server/.env.example`): `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `PGLITE_DIR`, `CORS_ORIGIN`. Deployment notes for an AWS EC2 box are in [deploy/DEPLOY.md](./deploy/DEPLOY.md).

**Run all tests:**
```bash
npm test
```

**Run property-based tests only:**
```bash
npm test --workspace=packages/shared
```

---

## Demo

Live URL: **https://vixitai.com/hearby/** (landing) · **https://vixitai.com/hearby/app/** (app). Free, no account needed, up until at least 29 January 2027.

Demo video: _(coming — will be added before submission, under 3:00, public on YouTube)_

---

## How we used Kiro

Kiro CLI wrote the specs, steering docs and hooks and the first phases of the build (shared logic, start of the server). When its credits ran out, the remaining phases were built by another coding agent (Claude Code) working from the same Kiro specs and task list. [KIRO.md](./KIRO.md) has the full write-up:

- **Spec-driven development** — `hearby-core` (requirements-first, EARS) and `radioprint` (design-first)
- **Steering docs** — five always-on files: product, tech, structure, design and the Kiroween rules checklist. The design steering was rewritten on 4 Dec (3D collage → dashboard system) and every screen rebuilt from the new `ui-dashboard` spec
- **Agent hooks** — `.kiro/hooks/quality.json`: related tests on save, a rules-and-secrets check on stop, a README honesty sync after tasks
- **Property-based testing** — fast-check suites for money, booking states, geohash, demand privacy floor, rotating IDs and RadioPrint
- **Custom agents** — `rules-checker` (read-only audit against the Kiroween checklist)
- **MCP** — filesystem server scoped to `.kiro` and `docs`
- **Kiro powers** — none used

---

## License

[MIT](./LICENSE) — see LICENSE file.
