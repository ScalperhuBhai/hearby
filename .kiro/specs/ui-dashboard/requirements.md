# ui-dashboard — requirements (EARS)

Why: on a laptop (where judges open the URL) the app was one phone column stretched across the screen, with tilted,
blurred and rotating cards that clipped names ("@rajan_plumbe r"). A real app at desktop size has a sidebar, a page
header, stat cards and panels. Platform: **web only** (owner decision 3 Dec). Ids UI-n.

## Shell
- **UI-1** While signed in on a window 1024 px or wider, the app shall show a fixed left sidebar (248 px: wordmark,
  channel tag with signal meter, navigation for the active role, demo controls, signed-in user) and a fluid content
  area capped at 1440 px.
- **UI-2** While signed in on a window narrower than 1024 px, the app shall show a top bar and a bottom tab bar with the
  same destinations; no content shall scroll sideways at 360 px.
- **UI-3** Every page shall open with a page header: title, one line of context, and at most one primary action
  (signal orange) plus one secondary action.
- **UI-4** Navigation items shall show a line icon, a label and, where it exists, a count; the current page shall be
  marked by a raised surface, not by colour alone (`aria-current="page"`).

## Pages
- **UI-5** Resident overview (`/tune`) shall show stat cards (on the channel, workers within 50 m, nearest worker, your
  booking), the channel radar, and a table of everyone on the channel with distance band and trust line.
- **UI-6** The channel radar shall place each person on a ring for their distance band (<10, 20, 40, 80, 150 m) with the
  50 m edge marked. Angles are decorative and derived from the handle; the radar shall say so and shall never show an
  address, coordinates or a phone number.
- **UI-7** Call the channel (`/call`) shall be a two-column form: trade, problem, timing and Send on the left; price band,
  in-range workers of that trade and the commission on the right. Sending shows who is being called and a Cancel.
- **UI-8** Jobs done nearby (`/range`) shall list demand-map cells as selectable rows (trade, jobs, last job, price) and
  a booking panel with the price breakdown (price, Hearby 15 %, worker payout).
- **UI-9** Booking (`/booking/:id`) shall show a 5-step progress bar (accepted → on the way → arrived → done → rated), the
  current step's action as the primary button, the other party's trust card, safety tools and the booking chat.
- **UI-10** Worker offers (`/offers`) shall show stat cards (offers waiting, today's payout, present-verified jobs,
  trust level) and an offers list, nearest first, each row with trade, description, distance band, price band and Accept.
- **UI-11** Earnings (`/earnings`) shall show payout, Hearby commission and jobs for Today / All time, and progress to the
  trusted level (10 present-verified jobs).
- **UI-12** Onboarding shall be a two-column page: what Hearby does on the left; Demo neighbourhood (primary) and
  Join / Log in on the right.

## Craft (from heydamir/unslop, CC BY 4.0)
- **UI-13** No 3D tilts, rotating rings, blur, coverflow or looping motion. Motion only for hover/press and state changes,
  one easing curve, and none when the user prefers reduced motion.
- **UI-14** One neutral ramp, three text roles, one accent (signal orange) for the primary action and selection; trade
  colours appear only as small dots. Text contrast ≥ 4.5:1, buttons included.
- **UI-15** Type is Geist (served by Hearby, no third-party font requests) with Geist Mono for figures, distances, codes
  and the channel tag; weights 400–600; sentence case labels; tabular numbers.
- **UI-16** Spacing on a 4 px grid; radius 8 for controls, 12 for cards, 16 for panels.
- **UI-17** Every interactive element keeps an accessible name; the journey labels used by the judge test stay
  (`Enter as demo resident`, `Call the channel`, `Send your call to the channel`, `Accept`, `On my way`, `I've arrived`,
  `Confirm arrival`, `Mark done`, `Confirm done and rate`, `Earnings`).

## Workers and calling (owner reference schearby1.PNG, 4 Dec)
The owner's reference is a 3-screen phone kit: a full-colour "searching nearby" screen, a tabbed list of profile cards
with three actions, and a tabbed grid. Hearby keeps the patterns and drops the photos (no faces are ever shown).
- **UI-18** After Send, the call shall show a full-colour (accent) panel with a centre button, rings and the workers being
  called placed by distance band, a live state and Cancel; on desktop the list of who hears the call sits beside it.
- **UI-19** Workers (`/workers`, "Near you") shall list workers on the channel as cards (initials portrait in the trade
  colour, handle, trade, sector, distance band, jobs done, present-verified, rating or "not rated yet") with three
  actions: Call (opens Call the channel for that trade), Channel chat, Save. Tabs: Nearest / Most trusted / Top rated;
  trade filter.
- **UI-20** "My workers" shall show a grid with tabs Worked for you (from your finished bookings) / Saved / On the channel
  now; a dot marks who is on the channel now.
- **UI-21** Phone tabs shall be Overview · Workers · Call · Chat · Settings; the desktop sidebar adds Jobs done nearby.
- **UI-22** `/v1/channel` people shall include `rating` (average present-verified stars, one decimal, null until rated).

## Straight into the product (4 Dec, owner)
- **UI-23** Opening `/app/` with no session shall create a private demo neighbourhood and land on the overview
  (`?as=worker`: the worker's offers); pages without a session go to `/app/`. Joining with your own handle stays at
  `/app/onboarding`, which is where Sign out leads and where a failed demo (e.g. rate limit) lands with the reason.
- **UI-24** A first-time visitor shall see a three-screen intro once per browser (owner reference 3ki1.PNG: electric blue,
  huge italic type, rendered 3D object stickers, status cards, a lime button): 1 "Your street's LIVE channel",
  2 "Call the channel" with In range / Nearby / Out of range cards, 3 "See who's near your door" on a map. Phone: one
  screen at a time with Next and Skip; desktop: the three side by side with one "Get me in".
- **UI-25** Colours: Lime `#B2FA0A` fills with Ink `#0F0E0E` text (never lime text on white; Deep Lime `#4F7A00` for
  accent text), Ink, Mist `#F2F4EE`, Stone `#5E605C`; electric blue `#1F4BFF` for bold panels (intro, calling).
- **UI-26** Art is rendered on our own GPU with SDXL 1.0 and documented in `docs/ART.md`; buttons, cards and motion stay
  code. Floating stickers bob gently; all motion stops under reduced motion.

## Overview map (4 Dec, owner reference uix.PNG)
- **UI-27** The overview shall be a map (the street-map art) with you in the middle, a dashed 50 m ring, workers as
  bubbles (initials, trade object, "NAME · N MINS"; the nearest one larger with a "NEAREST · TRADE" label), neighbours
  as anonymous "?" squares, and the channel's numbers on the map: channel and sector title, people on the channel and
  signal, workers within 50 m, an open booking. One blue "Call N workers" button. Nobody overlaps: people are placed on
  their distance ring, nearest first, each in the free spot farthest from the others; positions are decorative.
- **UI-28** Headings, panel titles and figures use bold italic display type; primary buttons are lime with an ink
  outline; the active sidebar row is electric blue.

## Tune in, live GPS, zoom, demo autopilot (4 Dec, owner)
- **UI-29** WHEN a signed-in visitor opens the app AND location is not yet allowed, THE app SHALL show a centre-screen
  "Tune in to your street" prompt (CB-radio voice) explaining that the channel is everyone within 50 m, with
  "Allow location" and "Not now · use the demo street"; a blocked state SHALL explain how to re-allow. When a fix
  arrives, the map SHALL show the user's OWN live position (pin, accuracy ring, coordinates) and a LIVE GPS chip.
  Other people SHALL still be shown only as distance bands; their coordinates are never sent to clients.
  Real accounts SHALL post presence from the live fix; demo streets keep their private server location so two
  visitors never share a channel.
- **UI-30** THE overview map SHALL zoom in and out (buttons and mouse wheel, 0.8×–2.2×) on the same illustrated street
  art; bubbles keep their size while distances spread; the art pans to a spot picked from the real position and
  drifts slowly. Every element on the map SHALL be clickable (workers → call that trade, neighbours → channel chat,
  worker count → workers, GPS chip → Tune in).
- **UI-31** WHEN a visitor in a demo street calls the channel AND nobody plays the worker tab within ~14 s, another
  demo worker of that trade SHALL answer through the public API (accept → on my way → arrival proven with the code →
  done), and the booking SHALL be labelled "Demo worker · answers by itself". Real accounts are never auto-answered.
