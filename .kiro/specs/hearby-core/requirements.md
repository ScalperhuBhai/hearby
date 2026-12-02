# hearby-core — requirements

## User stories

### Channel presence (tune in)

**US-01** As a resident, I want to open the app and immediately see how many neighbours and workers are on my local channel, so I know whether the channel is active before posting a job.

**US-02** As a worker, I want to appear on the channel as soon as I open the app, so residents can see me without any extra step.

**US-03** As any user, I want to see a signal-meter indicator that reflects how many people are on the channel, so the CB-radio metaphor is tangible.

### Post a job (call the channel)

**US-04** As a resident, I want to pick a trade (plumber / electrician / carpenter), describe the problem in one line, and choose "now" or a time, so I can post a job in under 30 seconds.

**US-05** As a resident, I want to see an upfront price band (min–max in rupees) before the job is sent, so I know what to expect before committing.

### Nearest-first offers

**US-06** As a worker within 50 m of the job, I want to receive the offer before workers who are further away, so proximity is rewarded.

**US-07** As a resident, I want only one worker to be able to accept my job, so I do not end up with two people arriving.

**US-08** As a worker, I want to see the job description and distance before accepting, so I can make an informed decision.

### Booking states

**US-09** As a resident, I want to track my booking through posted → offered → accepted → on_the_way → arrived → done, so I always know where the worker is in the flow.

**US-10** As a worker, I want to mark transitions (accept, on_the_way, arrived, done) from my own screen, so the resident sees live updates.

**US-11** As a resident, I want to rate the worker after the job is done, so the booking ends in the rated state.

**US-12** As either party, I want to cancel a booking that has not yet reached on_the_way, so either side can back out before the worker arrives.

**US-13** As a resident, I want the job to expire automatically after 10 minutes if no worker accepts, so I am not left waiting indefinitely.

### Commission

**US-14** As a worker, I want to see my payout (price minus commission) on the booking screen, so I know exactly what I will earn.

**US-15** As an operator, I want commission to be 10% of the price (rounded to the nearest paisa) for in-range bookings (worker ≤ 50 m), so closer workers cost less to serve.

**US-16** As an operator, I want commission to be 15% of the price (rounded to the nearest paisa) for out-of-range bookings (demand map), so longer-reach bookings carry higher commission.

### Demand map

**US-17** As a resident with no worker in range, I want to see a map of cells where each trade has worked recently, so I can find and book a worker even when nobody is nearby.

**US-18** As an operator, I want a cell to appear on the demand map only if at least 3 jobs happened there, so no single resident's home can be identified from the map.

**US-19** As a resident, I want to book an out-of-range worker directly from the demand map at the out-of-range price, so I still get help when my channel is empty.

### Channel chat and booking chat

**US-20** As any channel member, I want to send and receive text messages on the channel chat in real time over `/rt`, so I can ask neighbours questions outside of a formal booking.

**US-21** As a resident or worker on an active booking, I want a private chat inside the booking (also over `/rt`), so I can share access instructions or ETAs without broadcasting to the channel.

### Privacy

**US-22** As any user, I want other users to see only my distance band ("~40 m") and handle, never my exact coordinates or phone number, so my privacy is protected before a booking is accepted.

**US-23** As a resident, I want the worker to see my exact address only after they accept the booking, so the address is shared only when necessary.

**US-24** As any user, I want my Bluetooth discovery ID to rotate every 15 minutes, so I cannot be tracked persistently by other devices.

---

## Acceptance criteria (EARS format)

### AC-01 — Channel presence on connect

WHEN a user opens the app and location permission is granted  
THE SYSTEM SHALL place the user on the geohash-7 channel for their current position within 3 seconds  
AND broadcast a `PRESENCE_JOINED` message over `/rt` to all other members of the same channel  
AND return the current member count (neighbours + workers) in the channel presence response

### AC-02 — Channel member count

WHILE a user is on the channel screen  
THE SYSTEM SHALL reflect additions and departures of channel members within 5 seconds via `/rt` `PRESENCE_UPDATED` messages  
AND display the count as a signal-meter level (0 = no signal, 1–2 = low, 3–5 = medium, 6+ = strong)

### AC-03 — Post a job

WHEN a resident submits a job with a valid trade, description (1–120 chars), and schedule ("now" or a future ISO-8601 timestamp)  
THE SYSTEM SHALL create a booking record in state `posted`  
AND return the booking id, the price band (min_paise, max_paise), and state `posted` in the response  
AND set an expiry timer of 10 minutes from creation

### AC-04 — Nearest-first offer wave

WHEN a booking enters state `posted`  
THE SYSTEM SHALL send a `JOB_OFFERED` message over `/rt` to all workers whose current position is within 50 m of the job location  
AND set the booking state to `offered`  
AND IF no worker accepts within 2 minutes THE SYSTEM SHALL send `JOB_OFFERED` to workers within 50–150 m

### AC-05 — Single accept wins

WHEN two or more workers attempt to accept the same booking concurrently  
THE SYSTEM SHALL accept exactly one (the first to commit inside a serialised DB transaction)  
AND return HTTP 409 to all other workers  
AND send a `BOOKING_UPDATED` message with state `accepted` to the resident and the winning worker

### AC-06 — Booking state transitions

WHEN the worker calls the transition endpoint for an accepted booking  
THE SYSTEM SHALL allow only the transitions: accepted → on_the_way → arrived → done  
AND reject any other transition with HTTP 422  
AND broadcast a `BOOKING_UPDATED` message with the new state over `/rt` to both parties after each valid transition

### AC-07 — Rate after done

WHEN the resident submits a rating (integer 1–5) for a booking in state `done`  
THE SYSTEM SHALL set the booking state to `rated`  
AND store the rating against the worker  
AND return the final commission amount in integer paise

### AC-08 — Cancellation

WHEN either the resident or the worker cancels a booking in state posted, offered, or accepted  
THE SYSTEM SHALL set the booking state to `cancelled`  
AND broadcast `BOOKING_UPDATED` with state `cancelled` over `/rt` to both parties  
AND reject cancellation of bookings in state on_the_way, arrived, done, rated, expired, or cancelled with HTTP 422

### AC-09 — Expiry

WHEN 10 minutes elapse from booking creation with no worker having accepted  
THE SYSTEM SHALL set the booking state to `expired`  
AND send a `BOOKING_EXPIRED` message over `/rt` to the resident  
AND show the resident the demand map for their trade and location

### AC-10 — In-range commission

WHEN a booking is completed (state reaches `done`) and the worker's accepted-time position was within 50 m of the job  
THE SYSTEM SHALL record commission = ROUND(price_paise × 10 / 100) in integer paise  
AND record worker_payout = price_paise − commission  
AND ensure worker_payout + commission = price_paise exactly

### AC-11 — Out-of-range commission

WHEN a booking is completed and the worker was more than 50 m from the job at accept time (demand map booking)  
THE SYSTEM SHALL record commission = ROUND(price_paise × 15 / 100) in integer paise  
AND record worker_payout = price_paise − commission  
AND ensure out_of_range_commission ≥ in_range_commission for the same price_paise

### AC-12 — Demand map privacy floor

WHEN the demand map is requested for a given trade and bounding area  
THE SYSTEM SHALL return only geohash-7 cells where the count of completed bookings for that trade is ≥ 3  
AND never include the resident's or worker's exact coordinates or phone number in the response

### AC-13 — Demand map out-of-range booking

WHEN a resident selects a worker from the demand map and confirms the out-of-range booking  
THE SYSTEM SHALL create a booking record in state `posted` with is_out_of_range = true  
AND apply the 15% commission rate to this booking

### AC-14 — Channel chat

WHEN a channel member sends a chat message over `/rt` with type `CHANNEL_MSG`  
THE SYSTEM SHALL broadcast the message to all current members of the same geohash-7 channel within 1 second  
AND store the message with sender handle, timestamp, and channel id  
AND never include the sender's phone number or exact coordinates in the message payload

### AC-15 — Booking chat

WHEN a resident or worker sends a message over `/rt` with type `BOOKING_MSG` and a valid booking_id  
THE SYSTEM SHALL deliver the message only to the other party on that booking within 1 second  
AND reject the message with a `MSG_REJECTED` error if the sender is not a party to that booking

### AC-16 — Privacy: distance bands only

WHEN any user requests the list of channel members or nearby workers  
THE SYSTEM SHALL return distance as one of the bands: <10 m, ~20 m, ~40 m, ~80 m, ~150 m (rounded up to the next band)  
AND never return exact latitude/longitude or a phone number for another user

### AC-17 — Exact address after accept only

WHEN a worker's booking transitions to state `accepted`  
THE SYSTEM SHALL include the resident's exact address in the `BOOKING_UPDATED` `/rt` message sent to the worker  
AND not include the exact address in any earlier message or API response visible to the worker

### AC-18 — BLE ID rotation

WHEN 15 minutes elapse since a user's last BLE ID was issued  
THE SYSTEM SHALL issue a new rotating BLE ID derived from a server-side key  
AND the previous ID SHALL be invalidated for neighbour-confirmation purposes  
AND no two users SHALL be issued the same ID within the same 15-minute window
