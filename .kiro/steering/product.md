---
inclusion: always
---

# Hearby — product context

## One line
Hearby finds the nearest trusted plumber, electrician, or carpenter within 50 metres of your door and gets them to you in minutes.

## The Resurrection story (Kiroween category)
Before WhatsApp groups, neighbourhoods had **CB radio**: a local channel where anyone in range could say "anyone got a ladder?" and someone nearby answered. It died because range was random, anyone could listen in, and you never knew who was on the other end.

Hearby brings back **the local channel**, rebuilt with today's tech:

| Old CB radio | Hearby |
|---|---|
| Range set by antenna and luck | Your location puts you on a channel with everyone within ~50 m (radio matching on Android is designed, not built; the entry is web only) |
| Anyone could listen in | You see "@rajan_plumber, 40 m away" and a trust line, never a phone number or an address; neighbours show as anonymous "?" |
| A "handle" like *Rubber Duck* | A handle plus a verified badge and ratings |
| "Breaker breaker, anyone near Sector 9?" | **Call the channel**: post a quick job to everyone on your channel |
| No memory | **The demand map** remembers who helped where, so it works even when nobody is in radio range |

## Who it's for
1. **Residents** — a flat, a house, a small shop. Something broke now, and they want someone close, known to neighbours, and fast.
2. **Local workers** — plumbers, electricians and carpenters who live or work in the area. They want jobs within walking distance, with no lead fees.
3. **Neighbours** — lighter social layer: chat, lend a ladder, "who's a good AC guy?".

## MVP features (demo by 5 Dec 2026)
1. **Tune in** — open the app, join your local channel; see how many neighbours and workers are on it plus a signal meter.
2. **Call the channel (post a quick job)** — pick trade, describe the problem, pick now or a time.
3. **Nearest workers answer** — offers go out nearest first; a worker taps Accept and shows ETA.
4. **Booking** — confirmed with an upfront price band; worker marks on_the_way → arrived → done.
5. **Pay and rate** — resident confirms done and rates; commission recorded; real payments (UPI) come later.
6. **Out of range: demand map** — if no worker in range, shows past jobs near the resident (≥3-job privacy floor); book at out-of-range price.
7. **Channel chat** — text chat with channel, plus private booking chat.
8. **Privacy** — no phone numbers shown; locations rounded to distance bands until booking accepted; IDs rotate.

## Planned but NOT in demo (must say so)
Real UPI payments, worker ID verification, iOS, more trades, push notifications, scheduled jobs, disputes.

## Business model
| Stream | Rate |
|---|---|
| In-range booking | 10% commission |
| Out-of-range booking via demand map | 15% commission + out-of-range fee |
| Later: featured worker on a channel | Monthly fee |

Rates are proposals for the demo, not market claims.

## Demo video plan (target < 3:00)
- 0:00–0:15 Hook: tap leaking at 9 pm. "The plumber who fixed upstairs is 40 m away. You just don't know it."
- 0:15–0:35 Tune in: channel dial, 7 neighbours, 2 workers.
- 0:35–1:10 Call the channel: post "tap leaking"; worker accepts; ETA 2 min.
- 1:10–1:40 Booking flow: on_the_way → arrived → done → rate; commission shown.
- 1:40–2:10 Out of range: demand map, out-of-range booking.
- 2:10–2:35 Privacy + BLE: two Android phones, rotating IDs, no numbers shown.
- 2:35–2:55 Built with Kiro: specs, hooks, property tests on screen; end line.
