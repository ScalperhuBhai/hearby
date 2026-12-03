# public-demo — design

## Sandbox model
- Migration `012_sandbox.sql`: `"user".sandbox TEXT NULL`. The global `UNIQUE(handle)` becomes two partial unique
  indexes: `(handle) WHERE sandbox IS NULL` and `(sandbox, handle) WHERE sandbox IS NOT NULL` (PD-3).
- Login, register and dev-login filter `sandbox IS NULL` (PD-4). Report-by-handle resolves inside the reporter's
  own sandbox.
- `runSeed(pool, { sandbox, centreLat, centreLng })` seeds one neighbourhood around any centre; the shared seed
  (`npm run seed`) is the same call with no sandbox. Past jobs are generated per worker so that the trust numbers
  add up (PD-9).
- `POST /v1/demo/sandbox`: random 48-bit id, random centre in an area of about 25 km × 15 km. At 50 m channels the
  chance that two of 1,000 live sandboxes touch is far below 1 % (PD-2). The response is
  `{ sandbox, expiresInHours, resident, worker }`, each `{ token, user, lat, lng }`.
- `purgeSandboxes(pool, ids?)` deletes in FK order; the expiry job keeps sandbox neighbours fresh every 30 s and
  purges expired sandboxes every 10 min (PD-6).

## App
- `signInDemo` calls `/v1/demo/sandbox`; `resetDemo` = a new sandbox (PD-5). If a demo session's first call fails,
  the stored pair is cleared and onboarding shows the expiry note (PD-7).

## Hosting
- `HEARBY_BASE_PATH` drives the Expo `experiments.baseUrl` (`app.config.js`) and `EXPO_PUBLIC_API_URL`; a relative
  API base gets the page origin for the WebSocket. Landing links are relative (PD-11).
- `Dockerfile`: a build stage (npm ci, full build), then a runtime stage with only the server and shared production
  dependencies. It runs as the `node` user, keeps data in the `/data` volume and has a health check; the entrypoint
  makes the JWT secret (PD-12).
- `trust proxy` = loopback, link-local and unique-local only (PD-8).
