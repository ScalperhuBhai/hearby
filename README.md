# Hearby

**Hearby finds the nearest trusted plumber, electrician, or carpenter within 50 metres of your door — and gets them to you in minutes.**

Built for the [Kiroween 2026 Hackathon](https://kiroween.devpost.com) — category: **Resurrection**.

---

## The CB-radio resurrection story

Before WhatsApp groups, neighbourhoods had **CB radio**: a local channel where anyone in range could call out "anyone got a ladder?" and someone nearby answered. It died because range was random, anyone could listen in, and you never knew who was on the other end.

Hearby brings back **the local channel**, rebuilt with today's tech:

| Old CB radio | Hearby |
|---|---|
| Range set by antenna and luck | Bluetooth LE finds phones within ~50 m; GPS backs it up |
| Anyone could listen in | Rotating encrypted IDs — you see "a verified plumber, 40 m away", never a phone number |
| A "handle" like *Rubber Duck* | A handle plus a verified badge and ratings |
| "Breaker breaker, anyone near Sector 9?" | **Call the channel**: post a quick job to everyone in range |
| No memory | **The demand map** remembers who helped where |

---

## Features

### Built
- **Tune in** — channel dial ("CH 09 · Sector 9"), signal meter, and a curved ribbon of people on the channel (distance band only)
- **Call the channel** — trade tiles, one-line problem (120 chars), now/later, price-band preview, send with a ripple to 50 m
- **Nearest-first offers** — worker screen (dark) with a tilted card cascade; first accept wins; ETA after accept
- **Booking flow** — accepted → on the way → arrived (4-digit presence code) → done → rate; floating cards per step
- **Commission** — 10% in-range, 15% out-of-range, integer paise, from `packages/shared`
- **Out of range + demand map** — corridor fade, strip of jobs done nearby (3-job privacy floor), out-of-range booking at 15%
- **Channel chat and booking chat** — over the `/rt` WebSocket
- **Trust and safety UI** — "N jobs · M present-verified · trust level", Present-verified tick on ratings, Share live booking, SOS with the 112 helpline, Report, "Only trusted workers" setting
- **Earnings** — worker payout and Hearby commission, today / all time
- **Demo neighbourhood** — one-button login as a demo resident and a demo worker (two tabs, or the role switch in the header)
- **Web app** — Expo web build (`apps/app`); location from the browser with a fallback to the demo location

The app UI is typechecked, exports for web and has component tests; it has been checked against the live API flow but has not had a full manual browser pass yet.

### Planned
- **Android app** — real Bluetooth LE discovery (the Android build currently uses GPS only)
- **Sound and radio proof of presence** — the 4-digit code is the only proof method in the app today, and it is checked in the app, not on the server
- **Rotating BLE IDs on the device** — server-side derivation exists; the device side is not built

Not in the demo (planned for later): real UPI payments, worker ID verification, iOS, more trades, push notifications, scheduled jobs, disputes.

---

## Pre-existing code: none

This project was created from scratch after 30 October 2026, 9:00 am PT, for the Kiroween 2026 hackathon. No pre-existing code was incorporated. Standard open-source frameworks and libraries (Expo, Express, etc.) are used under their own licences.

---

## Setup

**Prerequisites:** Node 22, npm 10+, Postgres 16, Redis 7.

```bash
# 1. Clone
git clone https://github.com/<owner>/hearby.git
cd hearby

# 2. Install dependencies
npm install

# 3. Configure environment
cp apps/server/.env.example apps/server/.env
# Edit apps/server/.env — set DATABASE_URL, REDIS_URL, JWT_SECRET (min 32 chars)

# 4. Run database migrations
npm run migrate --workspace=apps/server

# 5. Start the API server (development)
npm run dev --workspace=apps/server

# 6. Start the Expo app (web, in a second terminal)
npm run build --workspace=packages/shared
EXPO_PUBLIC_API_URL=http://127.0.0.1:47101 npm run web --workspace=apps/app
```

The web app opens at `http://localhost:47110`. The API runs at `http://127.0.0.1:47101` (PGlite and in-memory pub/sub are used when `DATABASE_URL` / `REDIS_URL` are unset). Press **Demo neighbourhood** on the first screen to play both sides. Static web build: `npm run build:web --workspace=apps/app` (output in `apps/app/dist`).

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

Live URL: _(coming — will be added before submission)_

Demo video: _(coming — will be added before submission, under 3:00, public on YouTube)_

---

## How we used Kiro

Kiro (CLI) was the primary development tool throughout this project. See [KIRO.md](./KIRO.md) for the full write-up covering:

- **Spec-driven development** — every feature started from a requirements.md with EARS acceptance criteria before any code was written
- **Steering docs** — four always-on steering files kept every task aligned with the product vision, the locked tech stack, the repo structure, and the hackathon rules
- **Agent hooks** — vitest runs on every `.ts`/`.tsx` save; a rules-and-secrets check runs on session stop; README syncs after each completed task
- **Property-based testing** — fast-check tests for commission arithmetic, geohash neighbour symmetry, and booking state machine invariants
- **Custom agents** — a `rules-checker` agent audits the repo against the Kiroween compliance checklist
- **MCP** — Postgres MCP server for direct DB introspection during development

---

## License

[MIT](./LICENSE) — see LICENSE file.
