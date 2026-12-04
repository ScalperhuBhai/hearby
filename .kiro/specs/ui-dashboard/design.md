# ui-dashboard — design

## Direction (unslop)
- **Product:** Hearby finds the nearest trusted plumber, electrician or carpenter within 50 m and gets them to your door.
- **Character:** near, quick, plain-spoken.
- **World:** a neighbourhood radio channel: the street around your door, a dial, a signal meter, distance rings.
- **Moments:** (1) the channel radar on the overview; (2) the booking progress with the live ETA and the arrival code
  set large in mono.
- **Signature:** the channel tag `CH 36` in Geist Mono beside a 5-bar signal meter, in the sidebar and page headers.

## Tokens (`src/theme.ts`)
- Light graphite ramp: page `#fafafa`, card `#ffffff`, raised `#f4f4f5`, sidebar `#f6f6f6`, hairline `rgba(23,23,23,0.08)`.
- Text: primary `#171717`, secondary `#525252`, muted `#737373` (4.7:1).
- Accent: brand signal orange `#ff4a1c` for marks; button fill `#d63a0c` (4.7:1 with white). Selection tint `#fff1ec`.
- Trade dots: plumber `#3b63f5`, electrician `#d99a00`, carpenter `#1f8a5c`. Positive `#16a34a`, negative `#dc2626`.
- Radius 8 / 12 / 16. Shadow only `0 1px 2px rgba(0,0,0,0.05)`. Easing `cubic-bezier(0.22,1,0.36,1)`, 160 ms.
- Fonts: `public/fonts/Geist-Variable.woff2`, `GeistMono-Variable.woff2` (OFL), injected once with `@font-face` at
  `<base>/app/fonts/…`.

## Components (`src/components/`)
- `ui.tsx`: `Page` (header + body), `Panel`, `StatCard`, `Button` (primary / secondary / ghost / danger), `Segmented`,
  `Badge`, `Table` rows, `Field`, `ErrorNote`, `SignalMeter`, `ChannelTag`.
- `Icon.tsx`: inline SVG line icons (paths from lucide, ISC), 16/18 px, stroke 1.5, `currentColor`.
- `Shell.tsx`: sidebar ≥1024 px, top bar + bottom tabs below; replaces `Header.tsx`.
- `Radar.tsx`: SVG rings + dots; angle = hash(handle) → decorative; legend + caption.
- `PeopleTable.tsx`: replaces `Ribbon.tsx` (handle, role/trade, distance, trust line, Radio-confirmed badge).
- Removed: `CardCylinder`, `Ripple` loops, `tilt`, `ChannelDial`, `PagerDots`.

## Data
No API changes. Stat cards use `/v1/channel`, `/v1/offers`, `/v1/earnings`, `/v1/bookings` (existing).
