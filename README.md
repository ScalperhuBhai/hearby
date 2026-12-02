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
_(none yet — implementation begins after Phase 1 scaffold)_

### Planned
- **Tune in** — join your local channel; see neighbours and workers on a signal meter
- **Call the channel** — post a plumbing / electrical / carpentry job in under 30 seconds
- **Nearest-first offers** — workers within 50 m get the offer first; first accept wins
- **Booking flow** — posted → offered → accepted → on_the_way → arrived → done → rated
- **Commission** — 10% in-range, 15% out-of-range, calculated in integer paise, never floats
- **Demand map** — heat map of past jobs near you; book out-of-range workers; 3-job privacy floor
- **Channel chat** — real-time text chat with everyone on your channel (over `/rt` WebSocket)
- **Booking chat** — private chat inside each booking
- **Privacy** — distance bands only (no exact location), no phone numbers, rotating BLE IDs
- **Web app** — works in the browser for judges and residents without Android
- **Android app** — adds real Bluetooth LE discovery for the authentic "radio range" experience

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
npm run start --workspace=apps/app -- --web
```

The web app opens at `http://localhost:8081`. The API runs at `http://localhost:3000`.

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
