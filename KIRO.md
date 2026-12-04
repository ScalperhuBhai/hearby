# How we built Hearby with Kiro

Hearby is a hyperlocal trades-booking app: CB radio resurrected as a 50-metre neighbourhood channel. This file covers the eight required Kiro write-up topics. It is deliberately plain about what was and was not done.

**Who wrote the code.** The specs, steering docs, hooks and the first phases (P1 spec, P2 shared logic, the start of P3 server) were produced with Kiro CLI. When the Kiro CLI credits ran out partway through P3, the overnight supervisor handed the remaining phases (rest of the server, the Expo app, landing page, integration, RadioPrint/BLE, polish) to another coding agent, Claude Code, working from the same Kiro specs, steering docs and task list. So Kiro drove the spec and the foundations; much of the implementation was done by another agent under Kiro's specs. The run log is kept by the supervisor and shows the hand-over.

**4 Dec: UI rebuilt from a new spec.** Judges open the URL on a laptop, where the first design (3D card cylinders, tilted collages, coverflow with blur, from the original design steering) read as a phone mock-up stretched across the screen and clipped names. We wrote `.kiro/specs/ui-dashboard` (requirements UI-1…UI-17, design, tasks), replaced `.kiro/steering/design.md` with a dashboard design system (craft rules adapted from [unslop](https://github.com/heydamir/unslop) by Damir Sokolovsky, CC BY 4.0) and rebuilt every screen from it with Claude Code, since Kiro was still out of credits. The same two-tab judge journey passes at 1440 px and 390 px.

---

## 1. Kiro apps used

**Kiro CLI only.** We used Kiro CLI for the spec (requirements, design, tasks), the steering docs, the hooks file, the shared package (money, geohash, booking state machine, demand map, rotating IDs, RadioPrint maths) and the first part of the server. We did **not** use the Kiro IDE, Kiro Web or Kiro Crew. Everything ran in a terminal on a small shared machine.

## 2. Custom agents

One custom agent: `.kiro/agents/rules-checker.json`, a Kiro CLI agent config (it passes `kiro-cli agent validate`). It is read-only (file read, grep, glob, and a short allow-list of shell commands such as `git ls-files .kiro` and `check.sh`). Its prompt tells it to read `kiroween-rules.md` and report PASS / FAIL / OWNER for every item (OWNER = something only a person can do, like making the repo public). The same checklist prompt is used by the Stop hook in section 3.

Impact, honestly: during the build the checklist prompt ran as a one-off agent step at the end of phases, and it flagged real drift (a stale "none yet" Built list in the README, and a wrong claim in an earlier KIRO.md that `done` was a terminal booking state). The standalone `rules-checker` agent file was added in the last phase, so it did not shape the earlier work.

## 3. Agent hooks

`.kiro/hooks/quality.json` defines three hooks:

| Hook | Trigger | What it automates |
|---|---|---|
| Run vitest on TypeScript save | `PostFileSave` on `.ts`/`.tsx` | Runs `vitest related` for the saved file, so a broken commission, geohash or state-machine change shows up straight away |
| Rules check and secret scan | `Stop` | Agent prompt: audits the repo against the Kiroween checklist and looks for hard-coded secrets and tracked `.env` files; report-only |
| Sync README after task | `PostTaskExec` | Agent prompt: moves a feature from Planned to Built only if the implementing code exists |

We did not capture proof of each hook firing in every session, so we do not claim a specific number of catches. What we can say: the same three checks (related tests, rules/secrets audit, README honesty) were run by hand or by the supervisor at the end of every phase, and the README Built/Planned split is kept truthful (for example RadioPrint on Android is listed as Planned because the Kotlin has never been compiled).

## 4. Spec-driven development

**`hearby-core`** was written **requirements-first**: 24 user stories, 18 EARS acceptance criteria (`WHEN ... THE SYSTEM SHALL ...`), then `design.md` (data model, API, WebSocket messages, correctness properties) and `tasks.md` (numbered tasks, each pointing at requirement and design sections, ticked `[x]` as they finish).

**`radioprint`** (our proximity tech: Wi-Fi/cell/BLE fingerprints plus a sound handshake) was written **design-first**: we sketched the mechanism and privacy rules in `design.md`, then derived `requirements.md` and `tasks.md` from it. It suited a spec where the hard part was the idea, not the user stories.

How it compared with vibe coding: the specs gave every phase, including the ones done by a different agent, the same non-negotiables: integer paise for money (AC-10/AC-11), a serialised single-accept transaction (AC-05), distance bands never exact metres (AC-16), a privacy floor of 3 jobs on the demand map, raw router/tower ids rejected by the server. The task list also made a hand-over mid-build cheap: the next agent read `tasks.md`, saw what was ticked, and continued. The cost is up-front writing time and the need to keep the spec current (we had to fix several stale statuses along the way).

## 5. Steering docs

`.kiro/steering/` holds five files: `product.md`, `tech.md` (locked stack, commission rules, booking states), `structure.md` (layout and conventions), `design.md` (the design system: colours, type, layout, motion, UX rules; rewritten on 4 Dec from a 3D-collage look to a dashboard system, see the UI note above) and `kiroween-rules.md` (the compliance checklist, always included).

**Biggest difference: `kiroween-rules.md` and `design.md`.** The rules file kept every phase honest about the things that disqualify a submission (never ignore `.kiro`, disclose pre-existing code, only claim built features, MIT licence, English, no third-party trademarks or music). `design.md` gave the app one look (first a CB-radio 3D collage; on 4 Dec a dashboard system with lime buttons, ink text, electric-blue panels and bold italic display type, and every screen was rebuilt from the `ui-dashboard` spec) so screens written at different times still match. `tech.md` was a close third for the money rules.

## 6. MCP

`.kiro/settings/mcp.json` configures one server: the **filesystem MCP server** (`@modelcontextprotocol/server-filesystem`), scoped to `./.kiro` and `./docs` only. Purpose: let an agent browse the specs, steering and docs by tool call without being given the whole repo. We checked that the server package installs and starts with those directories. We did not use it heavily during the build, and we are not claiming it unlocked anything dramatic. An earlier draft of this file described a Postgres MCP server with query-plan inspection; that was never set up or used, so it has been removed. Development uses in-process PGlite, which has no network address to point an MCP server at.

## 7. Property-based testing

Tests use fast-check inside vitest. Properties by area, with the requirements they cover:

**Money (`money.test.ts`; AC-10, AC-11)**: commission is never negative; payout + commission equals price exactly; out-of-range commission is at least the in-range one; commission is always an integer; zero price gives zero commission.

**Booking state machine (`booking.test.ts`; AC-06 to AC-09)**: worker transitions only follow the defined path; `canCancel` is true only for posted/offered/accepted; terminal states accept no transition; no state transitions to itself; `transition` either returns a valid state or throws; EXPIRE is allowed only from posted/offered.

**Geohash (`geo.test.ts`; nearby and privacy requirements)**: `neighbours` gives 8 distinct hashes; none equals the input; adjacency is symmetric; encode/decode round-trips; distance bands never expose exact metres; output uses only valid base-32 characters.

**Demand map (`demand.test.ts`; AC-12)**: no cell with fewer than 3 jobs is ever returned, and aggregate-then-filter never reveals a small cell.

**Rotating BLE IDs (`ids.test.ts`; AC-18)**: IDs differ across epochs, differ across users in an epoch, are deterministic, are always 32-char hex, rarely collide in a cohort; `canRotate` is true exactly when the minimum gap has elapsed.

**RadioPrint (`radioprint.test.ts`, `chirp.test.ts`; radioprint spec)**: our SHA-256 and HMAC match Node crypto for arbitrary input; the raw-id detector rejects MAC-shaped tokens and accepts hashed ones; similarity properties; the sound chirp decodes back to the same 6-hex code for any code, start offset, 44.1/48 kHz and added noise.

**What PBT caught that we can document:** during P2, fast-check's counterexample for the rotating-ID property was an all-zero key with the all-zero user id at epoch 0 versus epoch 1: the first synchronous hash gave the *same* ID for both, so an ID would not have rotated. Hand-written examples used non-zero inputs and would not have hit it. The hash mixing was fixed so the epoch is mixed into the seed and the message. In the same run the state-machine tests exposed that `done` had been wrongly treated as terminal (it must still accept RATED). We did not find an IEEE-754 commission bug; an earlier draft claimed one, which was not supported by our history, so it is removed.

## 8. Kiro powers

**None.** We did not install or use any Kiro power. The only extension points we used are the ones above: steering, specs, hooks, a custom agent and one MCP server.
