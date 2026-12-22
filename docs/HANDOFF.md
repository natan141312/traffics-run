# Traffic Run — hand-off (22.12.2026)

## Who and how
Owner: Nachman Malka. Reply in Hebrew, short, direct, truth over compliments. They often read over Remote Control, so end with the question in one sentence.

## State
- Live: https://traffics-run.vercel.app (branch `main`). Preview copy: https://traffics-run-redesign.vercel.app (branch `redesign`).
- Done: real timetable search, hybrid bus+train+bus as one route, day/night, owner's logo, saving only when signed in, moving vehicle on the active trip (`liveRail`, `position`, `moveVehicle` in `src/app.js`).
- Not verified: signed-in saving with a real account, a real phone, device location.

## Alerts and WhatsApp share (on live, 22.12.2026)
- `src/alerts.js` (pure, tested): banner 5 min (plus the walk to the stop) before boarding, 3 min before getting off or changing, from the timetable. Sound, vibration and system notification after the button "הפעלת צליל והתראות" (`src/sw.js`, no caching). WhatsApp share link in the active trip.
- Checked at 375px with a simulated clock. Not checked on a real phone: sound, vibration, system notification.
- "התקנה / הפעלת התראות" (home and active trip): Android install dialog, iPhone Home Screen steps; WhatsApp button inside the alert. Install not tried on a real phone.
- Proposed, needs the owner's yes: Web Push for a locked phone (own VAPID keys, a subscription store, a delayed-job scheduler such as Upstash QStash; Vercel Hobby cron is daily only).
- Limit, told in the UI: not reliable with the phone locked or the tab closed (needs Web Push with a server scheduler, or a native app). Automatic WhatsApp needs the paid Meta platform: owner decides.

## Next task (owner, 22.12.2026). Alerts version 2d76d08 is on live.
Owner's words: "העיצוב יותר טוב אבל עדיין לא מספיק לטעמי יש מקומות שזה אייקונים לא וואו ותעשה פרופיל ואז שזה במסלול עובד זה מראה בלייב על הקו שזז בתחנות את הלוגו שלך וזמן אמת"
Work on `redesign`, preview only, ask before publishing.
1. Icons and design: review every screen at phone size, day and night, enlarged; redraw the weak ones as one set (tabs, buttons, route, empty states). Show before/after screenshots.
2. Profile screen (tell the owner this reading): name, email, saved routes, alert settings, day/night choice, sign out. Guests see what signing in adds. Saving stays signed-in only; do not rename stored fields.
3. Active trip: the moving marker is the owner's logo mark, travelling station by station, stops listed, passed ones marked.
4. Real time: never invent it. (a) Phone GPS from a button tap, stays on the device, places the marker, labelled "לפי המיקום שלך"; fall back to "לפי הלוח" when unavailable or far from the route. (b) Check with real requests whether real vehicle positions exist (Open Bus Stride API; MoT SIRI needs registration): freshness and coverage, then report. Use only if truly current and labelled; ask before any new account or key.

## Rules
- Work on `redesign`, deploy the preview only. Merge to `main` or deploy production only after the owner approves that change.
- Keep the labels מוביט / רכבת / הייבריד / נסיעה פעילה and the "Crafted by Malka Systems" footer. Route colours: green board, yellow change, blue get off. "עליתי" red unmarked, green marked.
- No keys or private data in the repo (public). The Firebase web config is public by design.
- No subagents unless asked. Commit after each finished item.

## Run, test, deploy
- `npm run dev` through preview_start "redesign" (`D:\programs\TrafficsRun\.claude\launch.json`, port 5180). Tests: `node --test` (28 pass).
- Deploys are manual (no Git link): Vercel connector `create_deployment`, teamId `team_DC5BuZCdpkj0DrZtGzGjJHQK`, skipAutoDetectionConfirmation "1", body `{"name":"traffics-run-redesign","project":"traffics-run-redesign","target":"production","gitSource":{"type":"github","org":"natan141312","repo":"traffics-run","ref":"redesign"}}`. Live: name/project `traffics-run`, ref `main`.
- Verify deployed files against git with curl + cmp; `node ../gtfs/live.mjs` tests the preview API, `../gtfs/prod.mjs` the live one.
- Scheduled task `traffic-run-schedules-refresh` (Sun/Wed 10:30) commits data to `main` and deploys: merge `origin/main` into `redesign` before new work.

## Context rule (owner's request)
When the context is about half full, or a phase ends: update this file, commit, and continue in a new session started from it instead of compacting.
