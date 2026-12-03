# public-demo — requirements (EARS)

Why: the judges' URL is public. With one shared demo street, two visitors would see each other's jobs, a worker tab
could accept someone else's call, and "Reset demo data" deleted everybody's data. Ids PD-n.

## Private demo neighbourhood
- **PD-1** When a visitor presses **Demo neighbourhood**, the server shall create a new sandbox (12 residents, 6 workers, their past jobs) at its own random location and return sessions for its demo resident and demo worker.
- **PD-2** The server shall never put two sandboxes in the same or neighbouring channel cells, so a job posted in one sandbox is never offered to another sandbox's worker.
- **PD-3** Every visitor shall see the same clean handles (`@ananya_r`, `@rajan_plumber`); handles shall be unique among real accounts and within one sandbox.
- **PD-4** Sandbox users shall not be reachable by password login, and a real sign-up may use a handle that also exists in a sandbox.
- **PD-5** When a visitor presses **New demo neighbourhood**, the app shall create a fresh sandbox and shall not change any other sandbox or real account.
- **PD-6** While a sandbox is younger than `SANDBOX_TTL_HOURS` (default 24), its seeded neighbours shall stay on the channel; when it is older, the server shall delete its users, jobs, offers, bookings, messages and reports, and the demand cells only it created.
- **PD-7** If a visitor returns with an expired sandbox, then the app shall go back to onboarding with the message "Your demo neighbourhood has expired…" instead of a broken screen.
- **PD-8** The server shall allow at most `SANDBOX_PER_HOUR` (default 30) new sandboxes per client address per hour, taking the address from `X-Forwarded-For` only from a private-network proxy.

## Numbers that add up
- **PD-9** A seeded worker's present-verified count shall equal their seeded completed jobs, and their stars shall be the average of those jobs' ratings.
- **PD-10** The channel's "on the channel" count shall be at least the number of people listed plus you.

## One build, any host
- **PD-11** The build shall serve the landing page at `<base>/`, the app at `<base>/app/`, the API at `<base>/v1` and the WebSocket at `<base>/rt`, where `<base>` is `HEARBY_BASE_PATH` ("" by default, "/hearby" on vixitai.com).
- **PD-12** `docker compose up --build` on a fresh clone shall start the same production build the live URL runs, with a JWT secret generated once and kept in the data volume; the server shall refuse to start in production without a 32+ character secret.
- **PD-13** `npm test` on a fresh clone shall pass without a prior build step.
