---
inclusion: always
---

# Kiroween 2026 — compliance checklist

Every task must verify these boxes before the work is considered done. A single unchecked item can disqualify the submission.

## §4 Repo and .kiro
- [ ] `/.kiro` exists at the **repo root** and is committed to git
- [ ] `.kiro` is **NOT in `.gitignore`** (not even a comment; this alone can disqualify)
- [ ] The repo is **public on GitHub** (not GitLab, not Bitbucket)
- [ ] GitHub shows an **MIT licence in the About section** (LICENSE file, standard text, GitHub-detectable)
- [ ] The repo contains **all source code, assets, and setup/run instructions**

## §4 Project
- [ ] Built using **Kiro** (CLI, IDE, Web, and/or Crew) — insufficient use disqualifies
- [ ] **New project**: all code created after 30 Oct 2026, 9:00 am PT
- [ ] **"Pre-existing code: none"** disclosed in README (this project has none)
- [ ] All text, video, and descriptions are in **English**
- [ ] The app **works** as shown in the video and description — do not demo unbuilt features
- [ ] Category selected: **Resurrection**

## §4 Submission materials
- [ ] **Working app URL** that is free and unrestricted until 29 Jan 2027
- [ ] If login is needed, credentials go in the Devpost form (not public)
- [ ] **Demo video** on YouTube (public):
  - Under **3:00** (judges stop at 3:00 — hard cutoff)
  - Shows the app **working** end to end on its device
  - **No copyrighted music** without permission
  - **No third-party trademarks** without permission
- [ ] Text description of features and functionality on Devpost
- [ ] Judges get **free, unrestricted access until 29 Jan 2027** — keep the deployment up
- [ ] Kiro write-up covers all 8 topics: IDE/CLI/Web/Crew, custom agents, agent hooks, spec-driven development, steering docs, MCP, property-based testing, Kiro powers

## §4 KIRO.md write-up (8 required headings)
- [ ] Kiro apps used (IDE / CLI / Web / Crew — which and how they differed)
- [ ] Custom agents (which, in which Kiro app, impact on the build)
- [ ] Agent hooks (which workflows automated, how they improved development)
- [ ] Spec-driven development (how the spec was structured, comparison with vibe coding)
- [ ] Steering docs (strategy, what made the biggest difference)
- [ ] MCP (capabilities added, what it made possible)
- [ ] Property-based testing (what it caught that unit tests missed, which requirements)
- [ ] Kiro powers (which powers or third-party tools used)

## §1 Deadline
- [ ] Submitted on **Devpost by Fri 4 Dec 2026, 2:00 pm PT** (Sat 5 Dec, 03:30 IST)
- [ ] No extensions exist. Late = not accepted.

## §6 Stage 1 pass/fail (automated + human)
- [ ] Project "reasonably fits the theme" (Resurrection: CB/neighbourhood radio revived)
- [ ] Project "reasonably applies Kiro" — specs, hooks, steering visible in repo

## §6 Stage 2 scoring reminders (5 × 20%)
- **Potential Impact:** real problem (broken tap at 9 pm), real audience (urban residents + local workers), measurable benefit
- **Technological Implementation:** variety of Kiro tools; deep use of specs, hooks, steering, MCP, PBT, agents, powers
- **Design:** complete product experience, not a proof of concept; CB-radio UI with channel dial and signal meter
- **Innovation/Idea:** CB radio resurrected with BLE rotating IDs + geohash + demand map — genuinely novel combination
- **Presentation:** video under 3:00, shows problem → tune in → call channel → accept → booking flow → out-of-range map → privacy → Kiro

## Traps — never do these
- Do NOT add `.kiro` to `.gitignore`
- Do NOT let the app URL go down before 29 Jan 2027
- Do NOT show features in the video that are not actually working
- Do NOT forget to disclose pre-existing code (even "none")
- Do NOT use copyrighted music or third-party trademarks in the video
- Do NOT submit after the deadline (no extensions)
- Do NOT use a private GitHub repo or one missing a detected licence
