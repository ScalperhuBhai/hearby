---
inclusion: always
---

# Hearby — repo structure and conventions

## Directory layout

```
hearby/                          repo root
├── .kiro/                       NEVER gitignored; committed in full
│   ├── steering/                always-on context for every task
│   │   ├── kiroween-rules.md    compliance checklist (re-check every task)
│   │   ├── product.md           what Hearby is and who it's for
│   │   ├── tech.md              stack, data model patterns, invariants
│   │   └── structure.md         this file
│   ├── specs/
│   │   └── hearby-core/         requirements-first spec (EARS)
│   │       ├── requirements.md
│   │       ├── design.md
│   │       └── tasks.md
│   ├── hooks/
│   │   └── quality.json         vitest on save; secret scan + rules check on Stop; README sync on task exec
│   ├── agents/                  custom agent definitions
│   └── settings/
│       └── mcp.json             MCP server config
├── apps/
│   ├── app/                     Expo (React Native) — web build + Android build
│   │   ├── src/
│   │   │   ├── screens/
│   │   │   ├── components/
│   │   │   └── hooks/
│   │   ├── app.json
│   │   └── package.json
│   └── server/                  Node 22 + TypeScript + Express
│       ├── src/
│       │   ├── routes/          Express routers, one file per domain
│       │   ├── ws/              /rt WebSocket gateway
│       │   ├── db/              pg pool, migrations runner
│       │   ├── migrations/      plain .sql files, numbered
│       │   └── index.ts         entry point
│       ├── tests/               vitest + PGlite integration tests
│       └── package.json
├── packages/
│   └── shared/                  pure TypeScript, no Node/Expo deps
│       ├── src/
│       │   ├── types.ts         shared domain types (Booking, Worker, Job…)
│       │   ├── commission.ts    commission/pricing pure functions
│       │   ├── geohash.ts       geohash helpers
│       │   └── states.ts        booking state machine transitions
│       ├── tests/               fast-check property-based tests
│       └── package.json
├── LICENSE                      MIT, standard text, GitHub-detectable
├── README.md                    setup + run + demo link + Kiro section + "Pre-existing code: none"
├── KIRO.md                      8-heading Kiro write-up for Devpost
└── .gitignore                   node_modules, dist, build, .expo, .env — NOT .kiro
```

## Naming conventions

- Files: `kebab-case.ts` for source, `PascalCase.tsx` for React components.
- DB tables: `snake_case`, singular (`booking`, `worker`, `job`).
- API routes: REST-ish, `/api/v1/<resource>`.
- WebSocket message types: `SCREAMING_SNAKE_CASE` strings, e.g. `JOB_OFFERED`, `BOOKING_UPDATED`.
- Environment variables: `SCREAMING_SNAKE_CASE`, loaded via `dotenv` in development; never committed.

## Code conventions

- TypeScript strict mode everywhere (`"strict": true`).
- Zod schemas define and validate all API request/response shapes; infer types from schemas.
- All DB queries go through the `pg` pool in `apps/server/src/db/`; no raw SQL in route handlers.
- Migrations are plain numbered `.sql` files run in order; never edit a committed migration.
- Commission and pricing logic lives exclusively in `packages/shared/src/commission.ts`; no copies elsewhere.
- Geohash logic lives exclusively in `packages/shared/src/geohash.ts`.
- Integer paise only for all money values — no floats, no `number` for money; use a branded type.

## Testing conventions

- `vitest` for all unit and integration tests.
- `PGlite` for server integration tests that touch the DB — no Docker required, runs in-process.
- `fast-check` for property-based tests in `packages/shared/tests/` — commission invariants, geohash neighbour properties, booking state machine transitions.
- Tests live next to source (`*.test.ts`) or in a sibling `tests/` folder.
- The PostFileSave hook runs `vitest run --reporter=verbose` on every `.ts`/`.tsx` save.

## Environment variables (never commit values)

```
DATABASE_URL          postgres://...
REDIS_URL             redis://...
JWT_SECRET            min 32 chars
PORT                  default 3000
NODE_ENV              development | production
```

## Git discipline

- Commit messages: imperative mood, ≤72 chars subject, blank line, then body if needed.
- No `Co-authored-by` lines from AI tools.
- No force-push to main.
- `.kiro/` is always committed; check before every push.
