---
inclusion: always
---

# Hearby — UI/UX design system (web app, dashboard layout)

Replaced on 4 Dec 2026. The first system (3D card cylinders, tilted collages, coverflow with blur) looked like a
phone mock-up stretched over a laptop and clipped content. Spec: `.kiro/specs/ui-dashboard`. Craft rules adapted from
[unslop](https://github.com/heydamir/unslop) by Damir Sokolovsky (@heydamir), CC BY 4.0.

## Direction
- **Product:** Hearby finds the nearest trusted plumber, electrician or carpenter within 50 m and gets them to your door.
- **Character:** near, quick, plain-spoken.
- **World:** a neighbourhood radio channel: the street around your door, a dial, a signal meter, distance rings.
- **Moments:** the channel radar on the overview; the booking progress with the live ETA and the arrival code.
- **Signature:** the channel tag `CH 36` in Geist Mono beside a 5-bar signal meter (sidebar and page headers only).

## Layout
- Platform is the **web**. At 1024 px and wider: fixed sidebar 248 px + fluid content capped at 1440 px, page padding 32.
  Below 1024 px: top bar + bottom tab bar, page padding 16, everything stacks in reading order, nothing scrolls sideways
  at 360 px.
- Every page: header (title, one line of context, one primary action, at most one secondary), then stat cards, then
  panels. Give the grid a rhythm: compact stats in a row, a wide panel next to a narrow one. Never a centred phone column.

## Colour (updated 4 Dec: lime + ink + electric blue)
- Lime `#B2FA0A` is the accent **fill** (primary buttons, selection, live marks, the active phone tab); text and icons
  on it are Ink `#0F0E0E`. Never lime text on white: use Deep Lime `#4F7A00` for accent text and lines.
- Ink `#0F0E0E` for text and the active sidebar item; Mist `#F2F4EE` page; white cards; Stone `#5E605C` secondary text.
- Electric blue `#1F4BFF` only for bold panels: the first-visit intro and the calling screen.
- Selected surfaces are solid lime, never pale tints. No gradients or glows.
- Trade colours only as small dots: plumber `#3b63f5`, electrician `#d99a00`, carpenter `#A0522D`.

## Type
- Geist for the interface, Geist Mono for figures, distances, prices, codes and the channel tag. Both are served by
  Hearby itself (`public/fonts`, OFL): no third-party font requests.
- Sizes: 12 meta, 14 body, 16 emphasis, 28–32 card figures, 28 page title. Weights 400/500, 600 rarely, in the app.
  Sentence case, tabular numbers, no trailing periods on labels and buttons.
- Bold panels (intro, calling) and the wordmark may use Geist 800 italic display type with tight tracking on big sizes
  only; small text keeps normal spacing.

## Components
- Radius 8 controls, 12 cards, 16 panels. Hairline borders; shadow at most `0 1px 2px rgba(0,0,0,0.05)`.
- Icons: one line set (lucide paths, ISC), 16/18 px, stroke 1.5, colour of their text role.
- Stat cards are a label, a number and one line of context. No sparklines or decoration.
- Navigation rows 36 px, icon column fixed, current page = Ink row with a lime icon + `aria-current="page"`.

## Art
- Rendered 3D objects and scenes from our own GPU (SDXL 1.0, `docs/ART.md`) for the intro, trade tiles, worker
  portraits and the calling screen. Buttons and cards are always code.

## Motion
- Hover/press colour changes and state changes, `cubic-bezier(0.22,1,0.36,1)`, 160 ms. Loops only where something is
  live or decorative on the intro: the calling pulse and slowly bobbing art stickers. No tilts of content, parallax or
  blur. `prefers-reduced-motion` stops all of it.

## UX rules
- One primary action per page, in the accent.
- **Never show a phone number, coordinates or an address** before a booking is accepted. The radar shows distance bands
  only; its angles are decorative and it says so.
- Every control has an accessible name; keep the judge-journey labels listed in UI-17.
- Every signed-in page shows the **Demo neighbourhood** controls in the sidebar (or the menu on small screens) so one
  judge can play both sides.
