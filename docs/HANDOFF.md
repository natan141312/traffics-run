# Traffic Run — hand-off (22.12.2026)

## Who and how
Owner: Nachman Malka. Reply in Hebrew, short, direct, truth over compliments. They often read over Remote Control, so end with the question in one sentence.

## State
- Live: https://trafficrun.vercel.app (branch `main`). Preview copy: https://traffics-run-redesign.vercel.app (branch `redesign`).
- Done: real timetable search, hybrid bus+train+bus as one route, day/night, owner's logo, saving only when signed in, moving vehicle on the active trip (`liveRail`, `position`, `moveVehicle` in `src/app.js`).
- Not verified: signed-in saving with a real account, a real phone, device location.

## Alerts and WhatsApp share (on live, 22.12.2026)
- `src/alerts.js` (pure, tested): banner 5 min (plus the walk to the stop) before boarding, 3 min before getting off or changing, from the timetable. Sound, vibration and system notification after the button "הפעלת צליל והתראות" (`src/sw.js`, no caching). WhatsApp share link in the active trip.
- Checked at 375px with a simulated clock. Not checked on a real phone: sound, vibration, system notification.
- "התקנה / הפעלת התראות" (home and active trip): Android install dialog, iPhone Home Screen steps; WhatsApp button inside the alert. Install not tried on a real phone.
- Proposed, needs the owner's yes: Web Push for a locked phone (own VAPID keys, a subscription store, a delayed-job scheduler such as Upstash QStash; Vercel Hobby cron is daily only).
- Limit, told in the UI: not reliable with the phone locked or the tab closed (needs Web Push with a server scheduler, or a native app). Automatic WhatsApp needs the paid Meta platform: owner decides.

## Icons, profile, live logo, phone position (on live since 22.12.2026, 647d86d, owner approved)
- `src/icons.js`: one redrawn family with an accent (`--ic`), own icons for light rail / cable / taxi, art on empty screens.
- Profile (the account screen): name (Firebase `displayName`), email, saved routes, alerts on/off, theme auto/day/night (`tr:theme`, read by `theme.js`), sign out. Guests see what signing in adds.
- Active trip: every stop listed, passed ones greyed, the logo mark (`src/icons/mark.svg`) moves between stop dots.
- Phone position: button on the current ride only, `src/gps.js` (tested), memory only; falls back to the timetable with the reason shown. Trips stored before this have no stop coordinates.
- Checked at 375px in the preview with a simulated position; the signed-in profile with a temporary stub (no real account, so saving the name is unchecked). Not checked on a real phone.
- Real vehicle data: Open Bus Stride API (no key, CORS open) has bus positions for 32 operators, but on 22.12 at 20:32 it was about 15 minutes behind, so it is not used. Judge freshness by `siri_snapshot__snapshot_id`, not `recorded_at_time`. MoT SIRI needs registration: the owner's decision. Rail coverage not checked.
- The `redesign` checkout is the worktree `D:\programs\TrafficsRun\redesign-wt`; `repo` stays on `main`.

## Owner feedback on the live version (22.12.2026) — fixed and published with the owner's yes
- "Where is the profile picture, icons/transitions/lines still bad, the logo should move on the route, login should be Gmail / mail based, not the plain Firebase one."
- Done on the preview: profile picture (Google photo, or one chosen on the device, stored only there), "המשך עם Google" button, icons on colour tiles, thick coloured lines, screen transitions, bigger logo (`mark.svg` is the logo's own mark) with an orange trail that moves by timetable even before "עליתי", and a labelled demo button.
- The Google button shows only once the provider is on. Owner action: Firebase console → Authentication → Sign-in method → enable Google; Settings → Authorized domains → add traffics-run-redesign.vercel.app.

## Branded verification mail (owner: "גם מייל ממותג", 22.12.2026) — on live with the owner's yes
- `api/verify-mail.js` + `server/mail.mjs` (tested, no dependencies): Firebase action link sent through the owner's Gmail SMTP; the link opens our site (`?mode=verifyEmail&code=`), which applies it. Without the keys it answers 503 and the app uses Firebase's mail.
- Owner sets in Vercel project `traffics-run` (Production), never in chat or the repo: `GMAIL_USER`, `GMAIL_APP_PASSWORD` (Google account, 2-step verification, App passwords), `FIREBASE_SERVICE_ACCOUNT` (Firebase, Project settings, Service accounts, Generate new private key: the whole JSON). Then redeploy. Not sent for real yet.
- Password-reset mail is still Firebase's.

## Phone layout and sign-in (owner, via the parent session, 22.12.2026) — preview only
- On phones the Malka Systems credit is the last line, under the tabs. "פתיחת Gmail" shows after a verification or reset mail to a Gmail address.
- Google button (sign-in and sign-up) is built and hidden until the provider is on. Apple sign-in not built: needs a paid Apple Developer account, owner decides.
- Owner dislikes the tab icons and may send reference images: wait for them before redrawing.

## UI and brand upgrade from the Gemini design (owner brief, 22.12.2026) — LIVE since 22.12 (71d33ff), owner approved
- Assets: Drive folder https://drive.google.com/drive/folders/1gLBhiWIfhufZnZySvvPF4G8mCE04ybXI holds TrafficRun-logo.png, TrafficRun-icons.png, TrafficRun-screens.png, TrafficRun-route.png (owner uploaded 22.12, "העליתי"; do not use older GPT designs). Applied: new logo, app icons and favicon, 3D art (src/art), colors, sign-in, empty state, trip details; 33/33 tests; checked on phone and desktop in the browser pane. Not done: tab icons are the 3D art (mockup shows line icons), combined route not re-checked against a real bus+train trip, signed-in profile and saved routes not re-checked, real phone not checked, Google button hidden until enabled in Firebase. Rollback point: tag before-gemini-redesign. Next changes: preview first, publish only after approval.
- Work in the `redesign-wt` worktree; tag or note the restore point (live = 3bae124). Show the owner the preview before any production deploy.
- Keep a restore point. Apply the logo to favicon and PWA/iOS/Android icons; one design system (colors, type, spacing, cards, buttons, loading and error states); sign-in, no-active-trip, single and combined route screens per the mockups; light/dark, RTL, mobile first and desktop; real components.
- Keep the labels מוביט / רכבת / הייבריד / נסיעה פעילה, the board/change/ride/alight flow with "עליתי", email auth and per-user routes, the Crafted by Malka Systems footer. No real-time claims. No active Google button unless Google sign-in works. No database or rules changes. Test mobile, desktop, RTL, both themes, sign-in, saved routes; preview for approval before live, with what changed and what is not done.

## Google sign-in (23.12)
- Enabled in Firebase (provider Google, support email = owner). The button shows on the live site. Not tested: a real Google login. The redesign preview domain is not in Authorized domains, so Google login fails there.
- The Google popup shows the public name "project-442666452593" (Firebase project setting), owner may want "Traffic Run".

## Gemini images and "alive and personal" (23.12) — LIVE since 23.12 (0d15b26), owner approved. Restore point: tag before-characters
- Used: the two 3-frame sheets (12 characters, `src/art/walk/*.webp`, 3 frames in a strip) and three door icons (swap/board/alight) on the step card.
- Not used: characters-12 (same figures), loading-screen (flat raster on white, another character, no night version; rebuilt in CSS), bus/train/tram/walk/user icons (the app already has 3D art; walk and user are weak).
- Done: route line with dots, character (or photo) marker that walks and hops, loading animation, display modes (`tr:display`, choice only), "למה המסלול הזה" (`src/why.js`, tested, timetable numbers only). Checked at 375px in the local server: first-run choice, search loading, route, picker, demo walk, board/swap/alight cards, quick and large-text modes; day and night were not both seen on every screen. No console errors.
- Not checked: real phone, photo badge with a signed-in account. No newer route image than TrafficRun-route.png: ask the owner if another was meant.

## 23.12, later — LIVE (0164c32), owner approved
Solid route line (no dots or gaps), top menu and card layout from 900px width, the boy on the loading screen.

## 23.12, evening — LIVE (d53dd04), owner approved
Picker arrow fixed, character face as profile picture, 2.8s opening screen and 1.8s minimum search loading with the chosen character (boy by default, art/walk/<id>-clear.webp).
Open: owner saw THIS ACTION IS INVALID in an email sign-in link. Firebase key and authorized domains check out, not reproduced; branded mail is not configured (/api/verify-mail returns 503), so Firebase sends its own mail.

## Live state (23.12)
- LIVE: c46b927, owner approved ("כן, לפרסם"): stop numbers, walk screen, route ribbon (direction A). Restore point: tag before-walk-and-ribbon (69d2974). Live files and /api/plan verified. New work again needs its own approval before `main`.

## Walk to the stop (23.12)
- `src/walk.js` (pure, tested) and the `walk` view in `src/app.js`: "לך לתחנה" on the step card, compass arrow, straight-line distance, stop number, Google Maps walking link. Checked at 375px with a stubbed position and synthetic compass events. Not checked: a real phone compass (iPhone and Android).
- Route screen: the owner chose direction A, built (mockups: `docs/mockups/route-screen.html`, private artifact https://claude.ai/artifact/Cj7PFYpTSKjSbCJc8BSHNQ; A = one ribbon, B = big next-step card). Next: camera overlay and search of any place (docs/PLAN-NEXT.md)., then camera overlay and search of any place (docs/PLAN-NEXT.md).
- Open: owner reports "This action is invalid" at sign-in on the phone: get a screenshot before touching auth.

## Backlog from a reviewer (23.12, relayed by other sessions; suggestions, not owner approval)
Full notes: `D:\programs\מנוע סדרות\traffic-run-compare-handoff.md`. One commit each, preview only, after the owner confirms the order:
1. Active trip from real GPS: progress and get-off alert (check `src/gps.js`, `src/alerts.js` first).
2. Choose departure or arrival time (check what exists).
3. Tight-transfer warning.
4. Favorites home / work / stations, saved only when signed in.
5. Route and lines map from GTFS.
6. Alerts with the phone locked: Web Push from a server (iPhone only after Add to Home Screen), timetable-based and said so. Needs a scheduler and VAPID keys the owner stores in Vercel: write a plan and owner steps first, create nothing. WhatsApp: official Business Platform only, needs the owner's account and payment, not now.
- Checked: Mahane Yehuda to Derech HaTechnion ends with line 71 after a 7-min walk. Walking straight from the Technion stop is 735 m, about 13 min by our estimate, arriving 08:42 against 08:43 by bus. The planner only walks to the destination within 400 m: consider a longer final walk when it arrives no later.
- Unverified: one console error "unknown error fetching the script" and no service worker registration in the built-in browser.
- No real-time claims, no Israel Railways API, the SIRI request is the owner's action.
- SIRI (per https://www.gov.il/he/pages/real_time_information_siri, relayed by another session, not verified): includes Israel Railways (times only, no vehicle position), not the Jerusalem light rail. The request form requires a static IP, so calls must come from a server with a fixed IP, not regular Vercel functions. Do not buy or open a server without the owner's approval; the owner has the form ready to sign.

## Before a public launch (23.12, relayed by another session; recorded, not to be run yet)
1. Security review: authentication and authorization, Firebase rules, `/api/*`, input handling, secrets in code, security headers.
2. Load and failure-recovery tests at 100 / 1,000 / 10,000 users, flooding and rate limiting.
3. Fix, retest, and report what was fixed, what remains, measured capacity and the cost to scale (mark unmeasured numbers as estimates).
- Limits: only against a local copy or a separate environment with external providers mocked. Never flood the live site or send load or attack traffic to Firebase, the Transport Ministry or any third party. Load on Vercel only after checking its terms. Live publish and any payment only with the owner's approval.


## Security review before launch (23.12) — on redesign, not published
- Fixed: coordinate bounds (a far-north point hung a function), per-address limits on /api/plan and /api/stops, verification-mail race and caps, security headers (vercel.json), last account's trip cleared on sign-out. XSS checked: clean. No secrets in git history (the Firebase web config is public).
- ORDER: live (`main`) still has the old coordinate bound. Publish the `isPoint` fix in `engine/service.mjs` to `main` (owner approval needed) before or together with any push of `redesign`: the repo is public and these commits describe the bug.
- Not verified: published Firestore rules (blocks a public launch), the proposed rules file (never run), Google and email sign-in and saved routes under the new headers, clearing on sign-out, real mail.
- Also for the owner: a stronger password policy in Firebase; whether the team ID and local paths stay in this public file.
- Owner actions: publish this to live after checking the preview (include a real Google login and saving a route under the new headers); compare `firestore.rules` with the console and publish; add a Vercel Firewall rate limit for /api/* (the code's limits are per instance) before setting the Gmail keys; restrict the Firebase web key by API (a referrer restriction would break the server's lookup); turn on email enumeration protection; check who can open the Drive folder named above.

## Lines and departures (24.12) — redesign preview only, not on live
- Home button "קווים ויציאות": departures from a station (25 at a time, later ones, any day in the data) and line-number search with variants, stops and departure times. `engine/board.mjs` (tested), `api/departures.js`, `api/lines.js` (240 per minute per address), `src/board.js`.
- Trains are searched by train number. No "near me" for stations, no real-time.
- Checked on the local server at 375px and desktop, day and night. Not checked on a real phone. Publishing to live needs the owner's yes.

## Home screen icon and refresh by the logo (24.12.2026, published with the owner's yes)
- App icons and favicon: the header logo's mark (`src/art/mark.png`) on white. Icon addresses carry `?v=2`; raise it whenever the pictures change. iPhones keep the icon from the day the app was added, so it must be removed and added again.
- Tapping the header logo plays the opening screen, reloads and lands on the search screen, also during a trip. With no connection it only goes to the search screen, because a reload would lose the app.

## Merge and polish (1.1.2027) — redesign preview only
- origin/main (8b77733) merged into redesign. Light CSS polish: sticky page headers, glass tab bar, press feedback, skeleton rows, two-column home from 900px. No Three.js, parallax or full-bleed: they add weight and help nobody find a bus.
- OPEN: data/net.bin.gz starts 2026-12-21 and ends 2027-01-03. Rebuild needs a fresh feed download (owner's yes). origin/main has had no "Refresh schedules" commit since 23.12: check the scheduled task, live data ends about 4.1.

## Rules
- Work on `redesign`, deploy the preview only. Merge to `main` or deploy production only after the owner approves that change.
- Keep the labels מוביט / רכבת / הייבריד / נסיעה פעילה and the "Crafted by Malka Systems" footer. Route colours: green board, yellow change, blue get off. "עליתי" red unmarked, green marked.
- No keys or private data in the repo (public). The Firebase web config is public by design.
- No subagents unless asked. Commit after each finished item.

## Run, test, deploy
- `npm run dev` through preview_start "redesign" (`D:\programs\TrafficsRun\.claude\launch.json`, serves `redesign-wt`, port 5180). Tests: `node --test` (42 pass).
- Deploys are manual (no Git link): Vercel connector `create_deployment`, teamId `team_DC5BuZCdpkj0DrZtGzGjJHQK`, skipAutoDetectionConfirmation "1", body `{"name":"traffics-run-redesign","project":"traffics-run-redesign","target":"production","gitSource":{"type":"github","org":"natan141312","repo":"traffics-run","ref":"redesign"}}`. Live: name/project `traffics-run`, ref `main`.
- Verify deployed files against git with curl + cmp; `node ../gtfs/live.mjs` tests the preview API, `../gtfs/prod.mjs` the live one.
- Stop numbers (GTFS stop_code, 4th field of `net.stops`): after any merge of data from `main`, rebuild with this branch's `python tools/build_data.py ../gtfs/feed.zip data/net.bin.gz`, use the feed the scheduled refresh used (an older `../gtfs/feed.zip` would roll the schedules back), or the numbers disappear (the scheduled refresh on `main` uses the old builder until `redesign` is merged).
- Scheduled task `traffic-run-schedules-refresh` (Sun/Wed 10:30) commits data to `main` and deploys: merge `origin/main` into `redesign` before new work.

## Context rule (owner's request)
When the context is about half full, or a phase ends: update this file, commit, and continue in a new session started from it instead of compacting.

- Address: https://trafficrun.vercel.app (23.12, added to Vercel and Firebase authorized domains). The old traffics-run.vercel.app still works. traffic-run.vercel.app belongs to someone else.

## Address and business search (23.12)
- (Since 25.12 only the backup, see "Our own places database".) `api/places` -> `server/geocode.mjs` -> Photon (OpenStreetMap, free, no key, fair use, no availability guarantee). Address endpoints cannot be saved or kept in recents (no stop id). Coordinates are accepted only inside Israel.
- Google sign-in shows "The requested action is invalid" on hosts missing from Firebase authorized domains (seen: traffics-run-redesign.vercel.app).

## Live times, own position and the way to the stop (24.12) — published on the owner's request
- Order of truth for times: the phone on board, SIRI (off, no key), bus positions from Open Bus Stride (6 minutes at most), the timetable. Rule from the owner: equal to the timetable keeps it, different shows the source. See README.
- The get-off alert follows the same order. A phone more than 1.5 km from the stop is never told to get off there.
- "המיקום שלי" is read again at every search older than a minute, and the watch restarts on every return to the app. Allowed once (`tr:loc`), it starts by itself in an active trip. iPhone may still ask again: that is Safari's decision.
- Walk screen: street route and map, wrong-stop warning, and on arrival the floor, platform and line. The official data has one point per station and no train platforms, so there is no indoor route.
- After every schedule refresh run `node tools/build_refs.mjs`, or new lines will have no live time (about 9% of lines have none already).
- Not checked: a real phone, compass, and long background on iPhone.

## Fastest way, walking and favourite places (24.12) — approved by the owner by voice, publish with tests
- `engine/plan.mjs`: hybrid now puts the fastest arrival first, whatever it rides, and keeps a sensible train route on the list (before: the train won even when far slower). `walkOnly` offers walking up to 30 minutes, or longer only when it beats every ride. Rides far longer than the walk are dropped. A change from bus to train keeps 5 minutes.
- The walking card shows an estimate; a tap asks `api/walk` for the street route and map.
- `src/places.js` (tested): home, work and other places. On this device only: guests until the site is closed, signed in under `tr:places:<uid>`. Not synced between devices: that needs a Firestore rule. Recent searches now keep addresses too, never the person's own position.
- Not checked: a real phone, a real signed-in account.

## Photo of the stop sign (24.12, published 25.12 with the owner's yes)
- `src/sign.js` reads the number with Tesseract (Apache-2.0, bundled in `src/vendor/ocr`, about 7 MB, loaded on the first photo only). The photo stays on the phone.
- `checkSign` compares the number with the trip's stop, the stops around it, and the position. Checked on made-up signs only, not on photos of real ones.

## Trip map and a position that restarts itself (24.12, published 25.12 with the owner's yes)
- `keepGps` does what leaving and entering the app did: a new watch on every return, one more question after 5 quiet seconds, a restart after 15. A denial that a phone sends around leaving the app no longer switches the position off (`refusal` in `src/gps.js`).
- `guideHtml` and `drawWalk` serve both the trip screen and the full walking screen. At the stop they switch by themselves to the wait ("מגיע בעוד", "מגיע עכשיו").
- `data/platforms.json`: numbered train platforms from OpenStreetMap, made by `tools/build_platforms.mjs`. Bus platforms of one station share one official point.
- `newVersion` reloads an app left open on old code, only from the trip screen or an empty search screen.

## Our own places database (25.12) — connected at the owner's request
- `api/places` -> `server/places.mjs` -> `data/places.sqlite` through `server/places-db.mjs` (built-in `node:sqlite`, server only, never sent to the phone). Photon (`server/geocode.mjs`) is asked only when the database has no full match or lacks the house number, and answers alone if the database cannot be opened.
- About 41,000 streets, 174,000 house numbers, 168,000 businesses and institutions. A house number that is missing is placed between its neighbours and marked "מיקום משוער לפי הרחוב". Gaps: streets in many Arab towns, house numbers outside the big cities.
- Sources and licences: OpenStreetMap contributors (ODbL), Overture Maps (CDLA-Permissive, ODbL), the Population Authority street list, Ministry of Transport stop names. The credit under the search results must stay; the database itself is under ODbL.
- Built 24.12.2026. The build scripts and the report are in the owner's project files, `traffic-run-places/`. Each refresh adds about 47 MB to git history, so refresh rarely.
- Roll back: publish `main` as of f8d413d.

## Train platforms (27.12)
- The owner says a platform is a must. No version of this app ever had one for trains: the official timetable (GTFS) leaves it empty.
- Israel Railways shows platforms on its own site only. In 9/2026 it threatened to sue the Better Rail app over direct use of its API, so its API is not used here. The Ministry's SIRI feed has the field `ArrivalPlatformName`; it needs a key and a fixed address.
- Until then `src/rail.js` shows how the station's board names the train, the platforms there are (OpenStreetMap, only where the list is complete), the platform itself where there is only one, and a link to the railway's site. It is worked out from the station code, so stored trips have it too. No platform is ever guessed.
- 27.12, from the field: the 07:23 from Haifa Center to Modi'in was 121 in our timetable and 115 on the station's board. The timetable's train numbers are therefore never shown. Time, last station and stops on the way matched.
- A newer version now loads by itself on every screen, on a return and every two minutes, also during a trip, and returns to the same screen (`newVersion`, `resume` in `src/app.js`).
