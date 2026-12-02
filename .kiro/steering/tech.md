---
inclusion: always
---

# Hearby — technology decisions (locked)

The stack is decided and matches the production Globees stack. Do not change it.

## Stack

| Layer | Technology |
|---|---|
| App | Expo (React Native) — `apps/app`; web build = judge URL; Android build adds real BLE discovery |
| API server | Node 22 + TypeScript + Express + zod + pg + pino + helmet + JWT — `apps/server` |
| Realtime | `ws` WebSocket gateway at `/rt` — channel presence, chat, job offers |
| Database | Postgres 16; plain SQL migrations; geohash columns with index for "within 50 m" |
| Shared logic | `packages/shared` — types, pricing/commission rules, geohash helpers (pure, property-tested) |
| Testing | vitest + PGlite (real Postgres in-process) + fast-check (property-based) |
| Cache / pub-sub | Redis — gateway fan-out and rate limits |
| Hosting | AWS Mumbai: ALB + EC2 with pm2 cluster + nginx, S3, SES |

## Repo layout

```
hearby/
  .kiro/                   steering/, specs/, hooks/, settings/mcp.json, agents/
  apps/app/                Expo app (web + Android)
  apps/server/             API + /rt gateway + migrations + tests
  packages/shared/         types, pricing, commission rules, geohash helpers
  LICENSE                  MIT (GitHub-detectable)
  README.md
  KIRO.md
```

## "Nearby" mechanics

**Web (judges):** browser asks for location. Server stores geohash-7 cell (~150 m × 150 m) and exact coordinates. "Within 50 m" query covers the cell and its 8 neighbours, then filters by real distance — one indexed query, no full scan.

**Android (real radio):** each phone broadcasts a rotating BLE ID (changes every 15 min; derived from a server-issued key so only the server can demap it). Phones that hear each other report "I heard ID X at signal strength −Y dBm"; the server confirms neighbours. Privacy: other users see a distance band ("~40 m") and a handle only.

## Commission rules (integer paise, never floats)

```
commission = round(price × rate)
rate = 10%  if worker is in range (≤ 50 m)
rate = 15%  if worker is out of range (demand map booking)
```

Implemented as pure functions in `packages/shared`. Property-based tests (fast-check) must verify:
- commission is never negative
- worker payout + commission = price exactly
- out-of-range commission ≥ in-range commission for the same price
- rounding never loses a paisa

## Booking state machine

```
posted → offered → accepted → on_the_way → arrived → done → rated
                                                           ↘ cancelled
posted / offered → expired  (10 min timeout, no accept)
posted / offered / accepted → cancelled
```

Offers go nearest-first in waves: 0–50 m first, then 50–150 m. Only one worker can accept; first-accept wins inside a DB transaction (SELECT … FOR UPDATE or equivalent).

## Demand map privacy floor

A cell is shown only if **at least 3 jobs** happened there. This prevents pinning any resident's home from a single booking.

## Scale targets (design for; not measured yet)

Design for 100k–1M users. API is stateless (pm2 cluster). Gateway presence in Redis. Nearby queries are geohash-indexed. Load test plan: k6, peak 5% of 1M online = 50k sockets. **Do not claim these numbers are measured in README or the video.**

## Kiro tooling in this project

| Tool | Usage |
|---|---|
| Steering (always-on) | product.md, tech.md, structure.md, kiroween-rules.md |
| Specs | `hearby-core` (requirements-first, EARS), `ble-discovery` (design-first) |
| Hooks | vitest on PostFileSave (.ts/.tsx); secret scan + rules check on Stop; README sync on PostTaskExec |
| Property-based tests | commission rules, geohash neighbours, booking state machine |
| MCP | Postgres MCP server for dev DB (or docs MCP) |
| Custom agents | `rules-checker` agent reads kiroween-rules.md and audits the repo |
