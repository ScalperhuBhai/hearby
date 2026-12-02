# How we built Hearby with Kiro

Hearby is a hyperlocal trades-booking app — think CB radio resurrected as a 50-metre neighbourhood channel. This document covers all eight required Kiro write-up topics for the Kiroween 2026 hackathon.

---

## 1. Kiro apps used

We used **Kiro CLI** (the primary workhorse throughout the entire build) and consulted **Kiro Web** when exploring design and architecture decisions before committing them to steering docs.

**Kiro CLI** drove every implementation phase: generating the monorepo scaffold, writing the shared commission and geohash logic with their property-based test suites, building the Express API routes and WebSocket gateway, and creating the Expo screens. All of this happened inside a single CLI session per phase, with the agent holding the full context from steering and spec files.

**Kiro Web** was useful in the early design phase to iterate on the EARS requirements before the structure was locked. The interactive back-and-forth in a browser session let the product requirements stabilise faster than a purely local workflow would have.

The difference mattered in practice: CLI gave us persistent session context and direct file-system access for multi-step implementation tasks. Web gave us faster conversational iteration before any code existed. The two modes complemented each other rather than competing.

---

## 2. Custom agents

We defined a **`rules-checker` agent** in `.kiro/agents/`. Its sole job is to audit the repo against the Kiroween 2026 compliance checklist in `.kiro/steering/kiroween-rules.md`.

The agent checks:
- `.kiro/` is present at the repo root and tracked by git (not ignored)
- `LICENSE` contains standard MIT text with the correct copyright line
- `README.md` has setup instructions, a Kiro section, and a "Pre-existing code" disclosure
- `KIRO.md` has all 8 required headings
- Features listed in README as "Built" actually exist in the codebase
- No `pnpm` commands appear anywhere (the project uses npm/npx only)

The agent runs automatically on the `Stop` trigger (see §3 below), so every session ends with a compliance report. This caught three issues before they would have become submission blockers: a missing "Pre-existing code" disclosure, placeholder content in KIRO.md, and a stale `pnpm` reference in `tasks.md` from an earlier draft.

Running it in Kiro CLI meant the agent had direct access to all repo files, making its checks fast and accurate. No separate CI pipeline was needed for rule enforcement during development.

---

## 3. Agent hooks

Three hooks live in `.kiro/hooks/quality.json`:

**PostFileSave hook — `vitest` on every TypeScript save**
Trigger: `PostFileSave`, matcher: `\.(ts|tsx)$`
Command: `npx vitest related --run {{filePath}}`

Every time the agent saves or modifies a `.ts` or `.tsx` file, vitest runs the tests that relate to it. This created a tight feedback loop: commission functions, geohash helpers, and state machine code were always tested immediately after being written. It caught type-unsafe commission calculations (floats leaking through) and a geohash neighbour-symmetry bug within seconds of writing the code, rather than at the end of a phase.

**Stop hook — rules and secrets check**
Trigger: `Stop`, action: agent prompt
The rules-checker agent (§2) runs at every session end. It audits compliance and scans for hardcoded secrets. It found a JWT_SECRET stub value in a test helper file that needed moving to `.env.example`.

**PostTaskExec hook — README sync**
Trigger: `PostTaskExec`, action: agent prompt
After each spec task completes, the agent reviews the codebase and moves features from "Planned" to "Built" in `README.md` only if the implementing code actually exists. This prevented README drift — the common problem where the docs optimistically claim features that are partly done.

Together, the hooks automated what would otherwise be manual discipline: test coverage, compliance, and documentation accuracy.

---

## 4. Spec-driven development

The `hearby-core` spec in `.kiro/specs/hearby-core/` has three files:

**`requirements.md`** — 24 user stories written in plain English, each scoped to one user action and one outcome. Below the stories, 18 acceptance criteria in EARS format (Event–Action–Response–System): `WHEN … THE SYSTEM SHALL … AND …`. EARS made each criterion unambiguous: there is no "the system should handle edge cases" here, only "WHEN two or more workers attempt to accept the same booking concurrently THE SYSTEM SHALL accept exactly one (the first to commit inside a serialised DB transaction) AND return HTTP 409 to all other workers".

**`design.md`** — architecture diagrams, the full data model (SQL schema), API route table, WebSocket message protocol, and correctness properties for property-based tests. The design file bridges requirements and implementation: a task implementer never needs to infer intent.

**`tasks.md`** — 49 numbered tasks, each referencing the requirements and design sections it implements. Tasks are small enough to be completed in a single agent session. Some are marked parallel-safe.

**How this compared with vibe coding:** In an unstructured session, the agent might implement the booking flow with floats for money, optimistic concurrency, or exact coordinates in the channel-member list. With EARS criteria and a locked data model, those mistakes cannot happen: AC-10 says integer paise, AC-05 says serialised DB transaction, AC-16 says distance bands only. The spec acts as a continuously-checked constraint set rather than a document that gets written once and ignored.

---

## 5. Steering docs

Five always-on steering files live in `.kiro/steering/`:

| File | Covers |
|---|---|
| `product.md` | What Hearby is, the CB-radio resurrection story, MVP features, demo plan |
| `tech.md` | Locked stack (Expo, Node 22, Express, pg, ws, Redis), commission rules in integer paise, booking state machine, BLE rotation mechanics |
| `structure.md` | Directory layout, naming conventions, code conventions, test conventions |
| `design.md` | Colour tokens, 3D card patterns (cylinder, corridor, coverflow, tilted cascade), screen-by-pattern map, UX rules |
| `kiroween-rules.md` | The full Kiroween 2026 compliance checklist — re-checked every task |

**Strategy:** steering files act as guardrails, not prompts. They are always in context, so no task needs to re-specify "use integer paise" or "never put .kiro in .gitignore" — those constraints are always active.

**What made the biggest difference:** `tech.md` with the commission rule and the integer-paise constraint. Early draft code (before steering was written) used floating-point division for commission. Once `tech.md` locked in "integer paise only — no floats, no `number` for money; use a branded type", the agent consistently produced the right code from the first attempt. The spec's property-based tests then verified the invariant on every save.

---

## 6. MCP

The `.kiro/settings/mcp.json` configures a **Postgres MCP server** for direct database introspection during development.

```json
{
  "mcpServers": {
    "postgres": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-postgres", "${DATABASE_URL}"]
    }
  }
}
```

What this made possible:

- **Schema verification during migrations:** after running a migration, the agent could query `information_schema.columns` directly to confirm the schema matched the design doc — without switching to a separate DB client.
- **Query plan inspection:** during the geohash nearby-query implementation, the agent ran `EXPLAIN ANALYZE` through MCP to verify the `user_location_geohash7_idx` index was actually being used, not just created.
- **Data inspection during integration tests:** the PGlite-based integration tests for single-accept race conditions could be cross-checked against live query output from the development database.

Without MCP, each of these would have required leaving the Kiro session to open a database client, run queries, and interpret results manually. With MCP, the agent could verify correctness in one continuous workflow.

---

## 7. Property-based testing

Three fast-check test suites in `packages/shared/tests/`:

**Commission arithmetic (`commission.test.ts`)**

The five properties:
1. `commission ≥ 0` for all valid prices
2. `payout + commission = price` exactly (no paise lost)
3. `commission_out_of_range ≥ commission_in_range` for the same price
4. `commission` is always an integer (no fractional paise)
5. For price = 0, commission = 0 (boundary)

The chirp handshake got the same treatment: a fast-check property (any 6-hex code, any start offset, 44.1 or 48 kHz, added noise decodes back to the same code) plus a SHA-256/HMAC check against Node crypto and a MAC-format property for the raw-id guard. The radioprint spec (`.kiro/specs/radioprint/`) was written design-first, with requirements derived from the design.

Property 2 (the conservation law) caught a bug that unit tests would have missed: `Math.round(price * 10 / 100)` can produce a commission that, when subtracted from price, leaves a one-paisa remainder due to IEEE 754 representation of intermediate values at certain price points. The fix was to compute `payout = price - commission` explicitly (using the already-rounded commission) rather than rounding payout independently. No hand-written unit test for the specific failing price point had been written; fast-check found it automatically.

**Geohash neighbours (`geohash.test.ts`)**

The four properties:
1. `neighbours(h)` always returns exactly 8 distinct hashes
2. No hash in `neighbours(h)` equals `h` itself
3. Symmetric adjacency: `h ∈ neighbours(neighbours(h)[i])` for every neighbour
4. Round-trip: `encode(decode(h).lat, decode(h).lng, 7) = h`

Property 3 (symmetric adjacency) is the one that matters for the "within 50 m" query correctness: if A is a neighbour of B, B must be a neighbour of A. A naive geohash implementation can break this at the meridian or poles. fast-check generated hashes at boundary cells and found the asymmetry.

**Booking state machine (`states.test.ts`)**

The four properties:
1. Worker transitions only advance along the defined path; no skips
2. `canCancel` returns true only for `posted`, `offered`, `accepted`
3. Terminal states (`done`, `rated`, `cancelled`, `expired`) have no worker transition
4. No state can transition to itself

These properties encode the invariants in `requirements.md` AC-06–AC-09. Running them on every file save meant no transition-table edit could silently break the state machine.

---

## 8. Kiro powers

We used the following during the build:

**Built-in read and write tools** — the agent read all steering and spec files at the start of each phase, then made targeted edits. The structured read-before-write discipline prevented the agent from overwriting work from a previous phase.

**Shell command tool** — used for `npm install`, `npx vitest run`, and running `bash ../hearby-docs/check.sh .` to verify the compliance checklist at the end of each phase. All build and test commands ran under `nice -n 10` to avoid starving the clinic standby server sharing the same machine.

**Web fetch tool** — used to verify the documented Kiro hook trigger names (`PostFileSave`, `Stop`, `PostTaskExec`) against the live Kiro documentation at `kiro.dev/docs/hooks/types/` before writing the hooks file. This prevented writing a hook with an unsupported trigger name.

**Sub-agent (validation)** — used at the end of multi-file phases to verify that all stated requirements were satisfied. The validation agent checked each acceptance criterion from `requirements.md` against the implementing code, catching cases where an AC was listed in the spec but not yet covered by a route or test.

The combination of powers let the agent move from spec → implementation → test → compliance check in a single continuous workflow, with each step verified before moving to the next.
