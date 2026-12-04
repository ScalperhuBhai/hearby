# ui-dashboard — tasks

## T-UI1 — Steering: replace design.md (3D collage) with the dashboard system
Refs: UI-13–UI-16. **Status:** [x] Done
## T-UI2 — Tokens, fonts, icons, base components
Refs: UI-14–UI-16. **Status:** [x] Done
## T-UI3 — Shell: sidebar / top bar + bottom tabs
Refs: UI-1–UI-4. **Status:** [x] Done
## T-UI4 — Resident: overview + radar + people table, call, jobs done nearby, settings, chat
Refs: UI-5–UI-8. **Status:** [x] Done
## T-UI5 — Booking page
Refs: UI-9. **Status:** [x] Done
## T-UI6 — Worker: offers, earnings
Refs: UI-10, UI-11. **Status:** [x] Done
## T-UI7 — Onboarding
Refs: UI-12. **Status:** [x] Done
## T-UI8 — Tests: component tests (people table privacy, radar caption, nav current page), typecheck
Refs: UI-6, UI-17. **Status:** [x] Done
## T-UI9 — Screenshots 1440 / 1024 / 390 before and after; judge journey on Docker and live
Refs: UI-1, UI-2, UI-17. **Status:** [x] Done
## T-UI10 — Calling screen (UI-18), Workers list + My workers grid (UI-19, UI-20), nav (UI-21), channel rating (UI-22)
Refs: UI-18–UI-22. **Status:** [x] Done
## T-UI11 — Auto demo on /app (UI-23), intro (UI-24), palette (UI-25), GPU art (UI-26)
Refs: UI-23–UI-26. **Status:** [x] Done
## T-UI12 — Overview map (UI-27) and display-type pass (UI-28)
Refs: UI-27, UI-28. **Status:** [x] Done
## T-UI13 — Tune-in prompt + live GPS (UI-29), map zoom + clickable map (UI-30), demo autopilot (UI-31)
- [x] `src/components/LocationGate.tsx`, `src/lib/location.ts` (permission state, live fix, coords), session liveFix
- [x] `ChannelMap`: zoom, live pin + accuracy ring, GPS chip, panning art, clickable neighbours / count
- [x] `apps/server/src/jobs/autopilot.ts`, hooked after job dispatch; booking `autopilot` flag + label
- [x] Verify: tests, typecheck, journey 1440/390, autopilot run in a demo street, Docker from a fresh clone
Refs: UI-29–UI-31. **Status:** [x] Done
