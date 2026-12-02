# radioprint — requirements (EARS)

Derived from `design.md`. Ids RP-n.

## Epoch and print upload
- **RP-1** When a signed-in user requests `GET /v1/radio/epoch`, the server shall return the current 15-minute epoch number, an epoch key that is identical for all users in that epoch, and the epoch end time.
- **RP-2** When a signed-in user posts a print with the current epoch and valid hashed entries, the server shall store it, replace that user's earlier print, and respond without echoing any token.
- **RP-3** If an entry or any other string in a print upload looks like a MAC/BSSID or a cell id, then the server shall reject the whole upload with `RAW_ID_REJECTED` and store nothing.
- **RP-4** If a print upload carries unknown fields, more than 64 entries, or an entry that is not a 16-hex token, then the server shall reject it with a validation error.
- **RP-5** If a print upload names an epoch other than the current one, then the server shall reject it with `EPOCH_STALE`.
- **RP-6** While a print is older than 15 minutes, the server shall ignore it in all comparisons and shall delete it in a purge pass.
- **RP-7** The server shall store and return only hashed tokens and coarse weights, never a BSSID, MAC, SSID, cell id or coordinate from a print.

## Matching and channel
- **RP-8** The similarity of two prints in the same epoch shall be `Σ min(w) / Σ max(w)`, symmetric, 1 for identical prints and 0 for disjoint ones.
- **RP-9** When the score is at least 0.5 the level shall be `building`; from 0.2 up to 0.5 `street`; below 0.2 none.
- **RP-10** When a user reads the channel, the server shall list radio neighbours before GPS neighbours and mark them `radioConfirmed: true` with a `radioLevel`.
- **RP-11** The channel response shall not contain scores or metres derived from RadioPrint.

## Proof of presence
- **RP-12** When a booking party submits proof method `radio`, the server shall accept it only if both parties have fresh prints scoring at least 0.5, and record strength 1.0.
- **RP-13** When the worker requests a hear code, the server shall issue a random one-time 24-bit code valid for 3 minutes, stored hashed.
- **RP-14** When a party submits method `sound` with the live hear code, the server shall record the proof with strength 0.7 and consume the code; a reused, wrong or expired code shall be rejected.
- **RP-15** When a party submits method `code` with the booking's 4-digit presence code, the server shall record strength 0.4; a wrong code shall be rejected. Only the resident may read the presence code.
- **RP-16** The server shall ignore any client-supplied strength.
- **RP-17** The worker badge shall read `N jobs · M present-verified · trust level`.

## Hear handshake (sound)
- **RP-18** The encoder shall turn a 6-hex code into a 1.2 s chirp using 16 tones between 18.0 and 19.5 kHz.
- **RP-19** For any 6-hex code, any start offset and mild noise, the decoder shall return the same code.
- **RP-20** When the buffer holds no valid frame (bad preamble or CRC), the decoder shall return null.
- **RP-21** When the microphone is blocked or the device cannot play the tones, the app shall offer the 4-digit code.

## Android module
- **RP-22** Where the platform is Android and the feature flag is on, the app shall collect Wi-Fi, cell and Bluetooth LE results through the local module, hash them with the epoch key in JS, and upload only the hashes.
- **RP-23** The app shall not start more than 4 Wi-Fi scans in any 2 minutes.
- **RP-24** Where the platform is web or iOS, or the flag is off, the app shall not call the module and shall keep using GPS.
- **RP-25** Before requesting runtime permissions the app shall show what each permission is for.
- **RP-26** The manifest shall declare `ACCESS_FINE_LOCATION`, `NEARBY_WIFI_DEVICES`, `BLUETOOTH_SCAN`, `BLUETOOTH_ADVERTISE`, `BLUETOOTH_CONNECT`.

## UI and honesty
- **RP-27** The channel shall show a "Radio-confirmed" badge for radio-matched people and a RadioPrint explainer card.
- **RP-28** The UI and docs shall never state exact metres for RadioPrint and shall never call the sound handshake "radio".
- **RP-29** The README shall mark RadioPrint on Android as "code complete, APK build pending" and the Hear handshake as built.
