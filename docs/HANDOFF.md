# Traffic Run — hand-off (22.12.2026)

## Who and how
Owner: Nachman Malka. Reply in Hebrew, short, direct, truth over compliments. They often read over Remote Control, so end with the question in one sentence.

## State
- Live: https://traffics-run.vercel.app (branch `main`). Preview copy: https://traffics-run-redesign.vercel.app (branch `redesign`).
- Done: real timetable search, hybrid bus+train+bus as one route, day/night, owner's logo, saving only when signed in, moving vehicle on the active trip (`liveRail`, `position`, `moveVehicle` in `src/app.js`).
- Not verified: signed-in saving with a real account, a real phone, device location.

## Next task: alerts before getting off and changing
Owner's words: "אני רוצה אוטומציה שתעדכן לפני ירידה החלפה וכו". Context: they asked whether WhatsApp messages from the original app can work.
- In the active trip, alert a few minutes before each alight and change (and the next boarding): on-screen banner, sound, vibration, system notification where the browser allows. Ask permission only from a button tap.
- Times come from the timetable and the manual "עליתי" mark. No real-time data exists; never invent it, and say so in the UI.
- Tell the owner the limit plainly: a website cannot be relied on to alert with the phone locked or the tab closed. That needs Web Push with a server scheduler, or a native app.
- Also offer a free "share to WhatsApp" button (prefilled message, user presses send). Automatic WhatsApp needs the paid Meta Business Platform; do not build it without the owner's decision.
- No WhatsApp code exists in the old copy we have.

## Rules
- Work on `redesign`, deploy the preview only. Merge to `main` or deploy production only after the owner approves that change.
- Keep the labels מוביט / רכבת / הייבריד / נסיעה פעילה and the "Crafted by Malka Systems" footer. Route colours: green board, yellow change, blue get off. "עליתי" red unmarked, green marked.
- No keys or private data in the repo (public). The Firebase web config is public by design.
- No subagents unless asked. Commit after each finished item.

## Run, test, deploy
- `npm run dev` through preview_start "redesign" (`D:\programs\TrafficsRun\.claude\launch.json`, port 5180). Tests: `node --test` (22 pass).
- Deploys are manual (no Git link): Vercel connector `create_deployment`, teamId `team_DC5BuZCdpkj0DrZtGzGjJHQK`, skipAutoDetectionConfirmation "1", body `{"name":"traffics-run-redesign","project":"traffics-run-redesign","target":"production","gitSource":{"type":"github","org":"natan141312","repo":"traffics-run","ref":"redesign"}}`. Live: name/project `traffics-run`, ref `main`.
- Verify deployed files against git with curl + cmp; `node ../gtfs/live.mjs` tests the preview API, `../gtfs/prod.mjs` the live one.
- Scheduled task `traffic-run-schedules-refresh` (Sun/Wed 10:30) commits data to `main` and deploys: merge `origin/main` into `redesign` before new work.

## Context rule (owner's request)
When the context is about half full, or a phase ends: update this file, commit, and continue in a new session started from it instead of compacting.
