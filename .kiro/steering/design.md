---
inclusion: always
---

# Hearby — UI/UX design system

## Visual style

The app sits on a **light grey canvas** (`#ebebe9`, matte finish). Text is near-black (`#0f0f0f`). The worker job-offer screen flips to a **dark canvas** (`#0b0b0b`).

Three accent colours carry all meaning:
- **Signal orange** `#ff4a1c` — the primary action colour; "Call the channel", the Accept button, any urgent action. Echoes the red call button on a CB radio.
- **Electric blue** `#1f4bff` — links, the channel dial, secondary interactive elements.
- **Mint** `#8fe3c0` — online / in-range status, the signal meter when the channel is active.

Cards have 28 px border-radius (photo cards 32 px), no border, and a soft long shadow (`0 30px 60px -20px rgba(0,0,0,.25)`). Rows that scroll sideways get an edge fade so content bleeds off gracefully.

Typography pairs **huge display numbers and glyphs** ("CH 09", "40 m", "2 min") with small 12–13 px labels. Use Inter or the system grotesk. Typographic tiles stand in wherever there is no photo.

Navigation pills are small, black, and rounded. A dot pager appears wherever there are more than two cards in a horizontal row.

## Motion

All 3D uses CSS transforms only: `perspective: 1200px`, `rotateY`, `rotateX`. Target 60 fps. Apply `prefers-reduced-motion: reduce` by collapsing all transforms to flat — the layout must still work and be fully usable with motion off. Never use JavaScript-driven animation where a CSS transition does the job.

## Screen-by-pattern map

### 1 · Tune in (home screen)
A big **channel dial** tile labelled "CH 09 · Sector 9" with a mint signal meter (strength 0 → none, 1–2 → low, 3–5 → medium, 6+ → strong). Below it a **curved ribbon** — a wide card bent like a scroll — showing the people currently on the channel (distance band label only, never an exact address). One orange button: **Call the channel**.

The 3D treatment here is a **card cylinder**: a ring of rounded cards (neighbour avatars/handles, typographic tiles, a "CH 09" card) rotating slowly in perspective on the landing hero.

### 2 · Call the channel (post a job)
Three big **typographic trade tiles** (Plumber, Electrician, Carpenter) laid as a card wall — a rotated grid of rounded cards fading to the edges. Below: a one-line problem field (120-char limit), a schedule picker (now / later), and a price-band preview. The orange Send button sends a ripple that grows outward to 50 m radius.

### 3 · Incoming offers (worker, dark canvas)
A **tilted cascade of cards** on the dark canvas with mint accents. Each card shows the trade, description, and distance band. Swipe right or tap Accept. After accept the ETA card slides in with a big two-digit countdown.

### 4 · Booking timeline
A **floating collage**: each booking step (accepted, on the way, arrived, done, rate) is an independent floating card at a slight angle. Each card carries one big number — ETA, distance, price. Cards land into place as the state advances.

### 5 · Out of range / demand map
When no worker is in range the view transitions through a **corridor**: the nearest workers recede in perspective into the distance. Below the corridor a **horizontal strip** of tall cards (with a burgundy tint) shows "jobs done nearby" — the demand-map cells. Tapping a cell opens the out-of-range booking at the 15% commission price.

### 6 · Channel chat and booking chat
Plain and quiet. No 3D in the chat view — the visual weight stays on the conversation. Channel chat is a standard bubble list; booking chat is the same, scoped to the two booking parties.

### 7 · Worker earnings
Two big numbers front and centre: today's payout and Hearby's commission. A **two-card side-by-side** layout (gradient text card + stat card, with a dot pager for the week/month/all-time views).

### 8 · Onboarding (resident vs worker)
A **coverflow** of two portrait cards — Resident (orange tint) and Worker (mint tint) — the selected card sitting sharp in the centre, the other motion-blurred behind. A dot pager below.

## UX rules

- Every screen has exactly **one primary action**, always in signal orange.
- The 3D and motion are decoration around usable controls. The app must be fully operable with motion off and with a screen reader — every card and button needs an accessible label.
- **Never show a phone number or exact address** before a booking is accepted (see privacy rules in `tech.md`).
- Design mobile-first at 360 px, then scale to tablet and laptop.
- Every screen ships with a **"Demo neighbourhood" affordance**: a button (visible only in development / demo mode) that seeds the channel with test data, so a judge alone on a laptop can experience a full booking flow end to end.
