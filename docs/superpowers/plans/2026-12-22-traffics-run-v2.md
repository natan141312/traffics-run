# Traffics Run v2 Implementation Plan

**Goal:** real bus + train route search on official schedules, with every screen redesigned around it.
**Spec:** `docs/superpowers/specs/2026-12-22-traffics-run-v2-design.md`. **Execution:** native, one session, no subagents.

## Global constraints
- Work only on `redesign`; `main` and production stay unchanged until the owner approves.
- Labels מוביט / רכבת / הייבריד / נסיעה פעילה and the Crafted by Malka Systems footer stay.
- Every time shown comes from the schedule and is marked "לפי הלוח".
- Firestore documents keep the existing fields (security rules may validate them).

## Spike result (2026-12-22)
14 days, whole country: 1.78MB file, 20s build, about 0.1s load, 119MB memory, 8–195ms per search.
So the file ships with the function: no Blob store, no region split.

## Tasks
- [x] 1. `tools/build_data.py feed.zip out [date]`: compact schedule file.
- [x] 2. `engine/net.mjs` (`parseNet`, `searchPlaces`, `nearbyPlaces`), `engine/plan.mjs` (`plan`). Test: `test/engine.test.mjs`.
- [x] 3. `engine/service.mjs`, `api/plan.js`, `api/stops.js` (POST, so locations stay out of URLs and logs). Test: `test/service.test.mjs`.
- [x] 4. Screens: `src/index.html`, `src/styles.css`, `src/app.js` (search, results, trip, active trip), `src/account.js` (Firebase), `src/icons.js`.
- [ ] 5. Verify on mobile and desktop, push, check the preview.
- [ ] 6. Scheduled data refresh in GitHub Actions (needs the owner's `workflow` permission; schedules run only from `main`).

## Calls made by the builder
- רכבת = Israel Railways only. מוביט = buses only. הייבריד = both, plus light rail, Carmelit/cable car and service taxis. On-demand lines are left out: they have no fixed times.
- A change needs at least 3 minutes plus walking time. An extra change must save over 5 minutes.
- Search works without signing in; saving a route needs a verified account.

## Review focus (each has a test)
Trips past midnight; no service (Shabbat); late search crossing into tomorrow; stops with the same name; Hebrew spelling variants.
