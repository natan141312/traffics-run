# Traffic Run — hand-off (22.12.2026)

## Who and how
Owner: Nachman Malka. Reply in Hebrew, short, direct, truth over compliments. They often read over Remote Control, so end with the question in one sentence.

## State
- Live: https://traffics-run.vercel.app (branch `main`). Preview copy: https://traffics-run-redesign.vercel.app (branch `redesign`).
- Done: real timetable search, hybrid bus+train+bus as one route, day/night, owner's logo, saving only when signed in, moving vehicle on the active trip (`liveRail`, `position`, `moveVehicle` in `src/app.js`).
- Not verified: signed-in saving with a real account, a real phone, device location.

## Alerts and WhatsApp share (done on `redesign`, 22.12.2026; not on live)
- `src/alerts.js` (pure, tested): banner 5 min (plus the walk to the stop) before boarding, 3 min before getting off or changing, from the timetable. Sound, vibration and system notification after the button "הפעלת צליל והתראות" (`src/sw.js`, no caching). WhatsApp share link in the active trip.
- Checked at 375px with a simulated clock. Not checked on a real phone: sound, vibration, system notification.
- "התקנה / הפעלת התראות" (home and active trip): Android install dialog, iPhone Home Screen steps; WhatsApp button inside the alert. Install not tried on a real phone.
- Proposed, needs the owner's yes: Web Push for a locked phone (own VAPID keys, a subscription store, a delayed-job scheduler such as Upstash QStash; Vercel Hobby cron is daily only).
- Limit, told in the UI: not reliable with the phone locked or the tab closed (needs Web Push with a server scheduler, or a native app). Automatic WhatsApp needs the paid Meta platform: owner decides.

## Next
Waiting for the owner: publish to live (merge `redesign` into `main`, deploy project `traffics-run`)?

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
