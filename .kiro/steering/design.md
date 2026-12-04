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

## Colour
- Light graphite ramp: page `#fafafa`, card `#ffffff`, raised `#f4f4f5`, sidebar `#f6f6f6`, hairline 8 % ink.
- Text roles: primary `#171717`, secondary `#525252`, muted `#737373`.
- One accent, signal orange. `#ff4a1c` for marks (radar centre, selection bar); `#d63a0c` as a fill under white text
  (4.7:1). Used for the primary action, the selection and one key figure. Nothing else is orange.
- Trade colours only as small dots: plumber `#3b63f5`, electrician `#d99a00`, carpenter `#1f8a5c`.
- No gradients, glows, coloured shadows, blur or tinted page backgrounds.

## Type
- Geist for the interface, Geist Mono for figures, distances, prices, codes and the channel tag. Both are served by
  Hearby itself (`public/fonts`, OFL): no third-party font requests.
- Sizes: 12 meta, 14 body, 16 emphasis, 28–32 card figures, 28 page title. Weights 400/500, 600 rarely. Sentence case,
  no uppercase tracked labels, tabular numbers, no trailing periods on labels and buttons.

## Components
- Radius 8 controls, 12 cards, 16 panels. Hairline borders; shadow at most `0 1px 2px rgba(0,0,0,0.05)`.
- Icons: one line set (lucide paths, ISC), 16/18 px, stroke 1.5, colour of their text role.
- Stat cards are a label, a number and one line of context. No sparklines or decoration.
- Navigation rows 36 px, icon column fixed, current page = raised surface + `aria-current="page"`.

## Motion
- Only hover/press colour changes and state changes, `cubic-bezier(0.22,1,0.36,1)`, 160 ms. No loops, tilts, parallax,
  rotating rings or blur. Respect `prefers-reduced-motion`.

## UX rules
- One primary action per page, in the accent.
- **Never show a phone number, coordinates or an address** before a booking is accepted. The radar shows distance bands
  only; its angles are decorative and it says so.
- Every control has an accessible name; keep the judge-journey labels listed in UI-17.
- Every signed-in page shows the **Demo neighbourhood** controls in the sidebar (or the menu on small screens) so one
  judge can play both sides.
